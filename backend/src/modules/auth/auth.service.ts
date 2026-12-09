import bcrypt from 'bcryptjs';
import jwt, { type SignOptions } from 'jsonwebtoken';
import { randomUUID } from 'crypto';
import { env } from '../../config/env.js';
import { prisma } from '../../utils/prisma.js';
import { AppError } from '../../middleware/error-handler.js';
import type { JwtPayload } from '../../middleware/auth.js';
import { recordAccess, getLockMinutesLeft, type AccessContext } from '../access-log/access-log.service.js';
import { nextMidnightUy, startOfTodayUy } from '../../utils/day-range.js';

function parseDuration(duration: string): number {
  const match = duration.match(/^(\d+)([dhms])$/);
  if (!match) return 7 * 24 * 60 * 60 * 1000; // default 7 days
  const value = parseInt(match[1], 10);
  const unit = match[2];
  switch (unit) {
    case 'd': return value * 24 * 60 * 60 * 1000;
    case 'h': return value * 60 * 60 * 1000;
    case 'm': return value * 60 * 1000;
    case 's': return value * 1000;
    default: return 7 * 24 * 60 * 60 * 1000;
  }
}

/**
 * Todas las sesiones se cortan a las 00:00 (hora de Uruguay): así cada día que alguien
 * trabaja queda un LOGIN_OK en el registro de accesos. Los dos tokens vencen como máximo
 * a la próxima medianoche, y el refresh rechaza cualquier token creado antes de la última
 * (eso corta también los emitidos antes de esta regla). No depende de ningún proceso programado.
 */
function issueTokens(payload: JwtPayload, now: Date = new Date()) {
  const restante = nextMidnightUy(now).getTime() - now.getTime();
  const accessMs = Math.min(parseDuration(env.jwt.expiresIn), restante);
  const refreshMs = Math.min(parseDuration(env.jwt.refreshExpiresIn), restante);
  const segundos = (ms: number) => Math.max(1, Math.ceil(ms / 1000));

  return {
    accessToken: jwt.sign(payload, env.jwt.secret, { expiresIn: segundos(accessMs) } as SignOptions),
    refreshToken: jwt.sign(payload, env.jwt.refreshSecret, { expiresIn: segundos(refreshMs) } as SignOptions),
    expiresAt: new Date(now.getTime() + refreshMs),
  };
}

export async function login(ficha: number, password: string, ctx?: AccessContext) {
  const usuario = await prisma.usuario.findUnique({ where: { ficha } });

  if (!usuario) {
    await recordAccess({ evento: 'USUARIO_INEXISTENTE', ficha }, ctx);
    throw new AppError(401, 'Credenciales inválidas');
  }

  // El bloqueo se chequea antes de la contraseña: si no, se podría seguir probando
  const lockMinutes = await getLockMinutesLeft(ficha);
  if (lockMinutes > 0) {
    await recordAccess({ evento: 'USUARIO_BLOQUEADO', ficha, usuarioId: usuario.id }, ctx);
    throw new AppError(429, `Demasiados intentos fallidos. Probá de nuevo en ${lockMinutes} minuto${lockMinutes === 1 ? '' : 's'} o pedile a un administrador que resetee tu contraseña.`);
  }

  if (!usuario.activo) {
    await recordAccess({ evento: 'USUARIO_INACTIVO', ficha, usuarioId: usuario.id }, ctx);
    throw new AppError(401, 'Credenciales inválidas');
  }

  const validPassword = await bcrypt.compare(password, usuario.passwordHash);
  if (!validPassword) {
    await recordAccess({ evento: 'LOGIN_FALLIDO', ficha, usuarioId: usuario.id }, ctx);
    throw new AppError(401, 'Credenciales inválidas');
  }

  const payload: JwtPayload = {
    userId: usuario.id,
    ficha: usuario.ficha,
    rol: usuario.rol.toLowerCase(),
    jti: randomUUID(),
  };

  const { accessToken, refreshToken, expiresAt } = issueTokens(payload);

  // Guardar refresh token en DB

  await prisma.refreshToken.create({
    data: {
      token: refreshToken,
      usuarioId: usuario.id,
      expiresAt,
    },
  });

  // Limpieza de paso: los refresh tokens vencidos (o de días anteriores) ya no sirven y si no
  // se borran se acumulan. Si falla no importa: el login ya está hecho.
  try {
    await prisma.refreshToken.deleteMany({
      where: { OR: [{ expiresAt: { lt: new Date() } }, { createdAt: { lt: startOfTodayUy() } }] },
    });
  } catch { /* se reintenta en el próximo login */ }

  await prisma.usuario.update({ where: { id: usuario.id }, data: { ultimoAcceso: new Date() } });
  await recordAccess({ evento: 'LOGIN_OK', ficha, usuarioId: usuario.id }, ctx);

  return {
    accessToken,
    refreshToken,
    usuario: {
      id: usuario.id,
      nombre: usuario.nombre,
      ficha: usuario.ficha,
      rol: usuario.rol,
      forcePasswordChange: usuario.forcePasswordChange,
    },
  };
}

export async function refreshAccessToken(refreshToken: string) {
  const stored = await prisma.refreshToken.findUnique({
    where: { token: refreshToken },
    include: { usuario: true },
  });

  // Vencido, o creado antes de la última medianoche: la sesión de ayer ya no sirve
  const now = new Date();
  if (!stored || stored.expiresAt < now || stored.createdAt < startOfTodayUy(now)) {
    if (stored) {
      await prisma.refreshToken.delete({ where: { id: stored.id } });
    }
    throw new AppError(401, 'Refresh token inválido o expirado');
  }

  try {
    jwt.verify(refreshToken, env.jwt.refreshSecret);
  } catch {
    await prisma.refreshToken.delete({ where: { id: stored.id } });
    throw new AppError(401, 'Refresh token inválido');
  }

  // Un usuario desactivado no puede seguir renovando la sesión: se cortan todas.
  if (!stored.usuario.activo) {
    await prisma.refreshToken.deleteMany({ where: { usuarioId: stored.usuario.id } });
    throw new AppError(401, 'Usuario inactivo');
  }

  const payload: JwtPayload = {
    userId: stored.usuario.id,
    ficha: stored.usuario.ficha,
    rol: stored.usuario.rol.toLowerCase(),
    jti: randomUUID(),
  };

  // Rotación: eliminar token anterior y emitir uno nuevo (que tampoco pasa de medianoche)
  const { accessToken, refreshToken: newRefreshToken, expiresAt } = issueTokens(payload, now);

  await prisma.$transaction([
    prisma.refreshToken.delete({ where: { id: stored.id } }),
    prisma.refreshToken.create({
      data: { token: newRefreshToken, usuarioId: stored.usuario.id, expiresAt },
    }),
  ]);

  return { accessToken, refreshToken: newRefreshToken };
}

export async function logout(refreshToken: string, ctx?: AccessContext) {
  const stored = await prisma.refreshToken.findUnique({
    where: { token: refreshToken },
    select: { usuario: { select: { id: true, ficha: true } } },
  });
  await prisma.refreshToken.deleteMany({ where: { token: refreshToken } });
  if (stored) {
    await recordAccess({ evento: 'LOGOUT', ficha: stored.usuario.ficha, usuarioId: stored.usuario.id }, ctx);
  }
}
