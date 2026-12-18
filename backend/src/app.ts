import express from 'express';
import cors from 'cors';
import path from 'path';
import { mkdirSync } from 'fs';
import { corsOptionsDelegate } from './config/cors.js';
import { errorHandler } from './middleware/error-handler.js';
import { requestIdMiddleware } from './middleware/request-id.js';
import authRoutes from './modules/auth/auth.routes.js';
import equipmentRoutes from './modules/equipment/equipment.routes.js';
import locationsRoutes from './modules/locations/locations.routes.js';
import dashboardRoutes from './modules/dashboard/dashboard.routes.js';
import historyRoutes from './modules/history/history.routes.js';
import loansRoutes from './modules/loans/loans.routes.js';
import licensesRoutes from './modules/licenses/licenses.routes.js';
import modelTemplatesRoutes from './modules/model-templates/model-templates.routes.js';
import serviceProvidersRoutes from './modules/service-providers/service-providers.routes.js';
import usersRoutes from './modules/users/users.routes.js';
import accessLogRoutes from './modules/access-log/access-log.routes.js';
import suppliesRoutes from './modules/supplies/supplies.routes.js';
import equipmentTypesRoutes from './modules/equipment-types/equipment-types.routes.js';
import integrationRoutes from './modules/integration/integration.routes.js';
import { APP_VERSION } from './config/version.js';
import { prisma } from './utils/prisma.js';

const app = express();

const uploadsDir = path.join(process.cwd(), 'uploads');
mkdirSync(uploadsDir, { recursive: true });

app.use(requestIdMiddleware);
app.use(cors(corsOptionsDelegate));
app.use(express.json());
// Las fotos se sirven con cabeceras que impiden que el navegador las interprete
// como otra cosa que una imagen (defensa extra si algún archivo raro llegara al disco).
app.use('/uploads', express.static(uploadsDir, {
  setHeaders: (res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'none'; img-src 'self'; sandbox");
  },
}));

app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-XSS-Protection', '1; mode=block');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Content-Security-Policy', "default-src 'none'");
  next();
});

/** Consulta real a la base con un tope de tiempo, para que el healthcheck no mienta */
async function checkDatabase(timeoutMs = 2000): Promise<boolean> {
  let timer: NodeJS.Timeout | undefined;
  try {
    await Promise.race([
      prisma.$queryRaw`SELECT 1`,
      new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('timeout')), timeoutMs); }),
    ]);
    return true;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

// Público (lo usan Docker y el deploy): no expone memoria ni detalles internos.
app.get('/api/v1/health', async (_req, res) => {
  const dbOk = await checkDatabase();
  res.status(dbOk ? 200 : 503).json({
    status: dbOk ? 'ok' : 'error',
    version: APP_VERSION,
    timestamp: new Date().toISOString(),
    uptime: Math.round(process.uptime()),
    db: dbOk ? 'connected' : 'unreachable',
  });
});

app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/equipment', equipmentRoutes);
app.use('/api/v1/locations', locationsRoutes);
app.use('/api/v1/dashboard', dashboardRoutes);
app.use('/api/v1/history', historyRoutes);
app.use('/api/v1/loans', loansRoutes);
app.use('/api/v1/licenses', licensesRoutes);
app.use('/api/v1/model-templates', modelTemplatesRoutes);
app.use('/api/v1/service-providers', serviceProvidersRoutes);
app.use('/api/v1/users', usersRoutes);
app.use('/api/v1/access-log', accessLogRoutes);
app.use('/api/v1/supplies', suppliesRoutes);
app.use('/api/v1/equipment-types', equipmentTypesRoutes);
app.use('/api/v1/integration', integrationRoutes);

app.use(errorHandler);

export default app;
