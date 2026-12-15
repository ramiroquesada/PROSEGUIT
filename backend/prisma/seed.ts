import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';

dotenv.config();

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL! });
const prisma = new PrismaClient({ adapter });

async function main() {
  console.log('Seeding PROSEGUIT...');

  // Ciudad por defecto
  const mercedes = await prisma.ciudad.upsert({
    where: { nombre: 'Mercedes' },
    update: {},
    create: { nombre: 'Mercedes' },
  });

  // Edificio (lugar físico) por defecto
  const edificio = await prisma.edificio.upsert({
    where: { nombre_ciudadId: { nombre: 'General', ciudadId: mercedes.id } },
    update: {},
    create: { nombre: 'General', ciudadId: mercedes.id },
  });

  // Sección Informática
  const informatica = await prisma.seccion.upsert({
    where: { nombre_edificioId: { nombre: 'Informatica', edificioId: edificio.id } },
    update: {},
    create: { nombre: 'Informatica', edificioId: edificio.id },
  });

  // Oficina Informática General
  const ofInformatica = await prisma.oficina.upsert({
    where: { nombre_seccionId: { nombre: 'General', seccionId: informatica.id } },
    update: {},
    create: { nombre: 'General', seccionId: informatica.id },
  });

  // Ubicaciones del sistema: en una base nueva las migraciones no pueden
  // crearlas porque todavía no existe ninguna sección. Sólo se crean si no
  // hay ya una oficina de ese tipo (p. ej. una base importada de v1).
  const oficinasSistema = [
    { nombre: 'Mantenimiento', tipo: 'MANTENIMIENTO' as const },
    { nombre: 'Stock disponible', tipo: 'STOCK' as const },
    { nombre: 'Depósito', tipo: 'DEPOSITO' as const },
  ];
  for (const { nombre, tipo } of oficinasSistema) {
    const existe = await prisma.oficina.findFirst({ where: { tipo } });
    if (!existe) {
      await prisma.oficina.upsert({
        where: { nombre_seccionId: { nombre, seccionId: informatica.id } },
        update: { tipo },
        create: { nombre, seccionId: informatica.id, tipo },
      });
    }
  }

  // Usuario Admin
  const adminHash = await bcrypt.hash('admin123', 12);
  await prisma.usuario.upsert({
    where: { ficha: 9999 },
    update: {},
    create: {
      nombre: 'Admin',
      ficha: 9999,
      passwordHash: adminHash,
      rol: 'ADMIN',
      activo: true,
      oficinaId: ofInformatica.id,
    },
  });

  // Usuario Ramiro (técnico)
  const ramiroHash = await bcrypt.hash('7844', 12);
  await prisma.usuario.upsert({
    where: { ficha: 7844 },
    update: {},
    create: {
      nombre: 'Ramiro Quesada',
      ficha: 7844,
      passwordHash: ramiroHash,
      rol: 'TECNICO',
      activo: true,
      oficinaId: ofInformatica.id,
    },
  });

  console.log('Seed completado: Admin (9999/admin123), Ramiro (7844/7844)');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
