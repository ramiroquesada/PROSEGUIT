import dotenv from 'dotenv';
import { resolve } from 'path';
import { z } from 'zod';

// quiet: el aviso de dotenv sale por stdout y ensuciaría la salida de los scripts (ej. --exportar > planilla.csv)
dotenv.config({ path: resolve(import.meta.dirname, '../../.env'), quiet: true });

const durationSchema = z.string().regex(/^\d+[smhd]$/, 'debe usar un formato como 15m o 7d');

const rawEnvSchema = z.object({
  PORT: z.coerce.number().int().min(1).max(65535).default(3001),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  DATABASE_URL: z.string().min(1, 'es obligatoria').refine(
    (value) => value.startsWith('postgresql://') || value.startsWith('postgres://'),
    'debe ser una URL de PostgreSQL'
  ),
  JWT_SECRET: z.string().min(16, 'debe tener al menos 16 caracteres'),
  JWT_REFRESH_SECRET: z.string().min(16, 'debe tener al menos 16 caracteres'),
  JWT_EXPIRES_IN: durationSchema.default('15m'),
  JWT_REFRESH_EXPIRES_IN: durationSchema.default('7d'),
  // Origenes extra separados por coma. Con el despliegue Docker habitual no
  // hace falta: nginx sirve la SPA y el API en el mismo origen, y eso se
  // detecta solo comparando Origin contra Host.
  CORS_ALLOWED_ORIGINS: z.string().default(''),
  // Clave del sistema externo de tickets (integración con Redmine). Vacía =
  // la API de integración responde 503 y no acepta pedidos.
  INTEGRATION_API_KEY: z.string().trim().default(''),
}).superRefine((values, context) => {
  if (values.NODE_ENV !== 'production') return;

  const placeholderPattern = /cambiar|placeholder|admin123/i;

  if (values.JWT_SECRET.length < 32 || placeholderPattern.test(values.JWT_SECRET)) {
    context.addIssue({
      code: 'custom',
      path: ['JWT_SECRET'],
      message: 'debe ser un secreto productivo aleatorio de al menos 32 caracteres',
    });
  }

  if (values.JWT_REFRESH_SECRET.length < 32 || placeholderPattern.test(values.JWT_REFRESH_SECRET)) {
    context.addIssue({
      code: 'custom',
      path: ['JWT_REFRESH_SECRET'],
      message: 'debe ser un secreto productivo aleatorio de al menos 32 caracteres',
    });
  }

  if (values.INTEGRATION_API_KEY && (values.INTEGRATION_API_KEY.length < 32 || placeholderPattern.test(values.INTEGRATION_API_KEY))) {
    context.addIssue({
      code: 'custom',
      path: ['INTEGRATION_API_KEY'],
      message: 'debe ser una clave aleatoria de al menos 32 caracteres (o quedar vacía)',
    });
  }

  if (values.JWT_SECRET === values.JWT_REFRESH_SECRET) {
    context.addIssue({
      code: 'custom',
      path: ['JWT_REFRESH_SECRET'],
      message: 'debe ser diferente de JWT_SECRET',
    });
  }
});

export function parseEnv(source: NodeJS.ProcessEnv) {
  const result = rawEnvSchema.safeParse(source);

  if (!result.success) {
    const details = result.error.issues
      .map((issue) => `${issue.path.join('.') || 'entorno'}: ${issue.message}`)
      .join('; ');
    throw new Error(`Configuración inválida: ${details}`);
  }

  return {
    port: result.data.PORT,
    nodeEnv: result.data.NODE_ENV,
    database: {
      url: result.data.DATABASE_URL,
    },
    jwt: {
      secret: result.data.JWT_SECRET,
      refreshSecret: result.data.JWT_REFRESH_SECRET,
      expiresIn: result.data.JWT_EXPIRES_IN,
      refreshExpiresIn: result.data.JWT_REFRESH_EXPIRES_IN,
    },
    cors: {
      allowedOrigins: result.data.CORS_ALLOWED_ORIGINS
        .split(',')
        .map((value) => value.trim())
        .filter((value) => value.length > 0),
    },
    integration: {
      apiKey: result.data.INTEGRATION_API_KEY,
    },
  } as const;
}

export const env = parseEnv(process.env);
