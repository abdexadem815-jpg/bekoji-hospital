import path from 'node:path';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import { env, isMysqlConfigured } from './server/config/env.ts';
import { getDb } from './server/db/adapter.ts';
import { errorHandler } from './server/middleware/errorHandler.ts';
import authRoutes from './server/routes/auth.routes.ts';
import dashboardRoutes from './server/routes/dashboard.routes.ts';
import patientsRoutes from './server/routes/patients.routes.ts';
import appointmentsRoutes from './server/routes/appointments.routes.ts';
import departmentsRoutes from './server/routes/departments.routes.ts';
import doctorsRoutes from './server/routes/doctors.routes.ts';
import reportsRoutes from './server/routes/reports.routes.ts';
import usersRoutes from './server/routes/users.routes.ts';
import activityLogsRoutes from './server/routes/activityLogs.routes.ts';
import settingsRoutes from './server/routes/settings.routes.ts';
import publicRoutes from './server/routes/public.routes.ts';

async function startServer(): Promise<void> {
  const db = getDb();
  await db.ping();

  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', async (_req, res) => {
    try {
      await db.ping();
      res.json({
        status: 'ok',
        database: isMysqlConfigured() ? 'mysql' : 'sqlite',
      });
    } catch {
      res.status(503).json({ status: 'error' });
    }
  });

  app.use('/api/public', publicRoutes);
  app.use('/api/auth', authRoutes);
  app.use('/api/dashboard', dashboardRoutes);
  app.use('/api/patients', patientsRoutes);
  app.use('/api/appointments', appointmentsRoutes);
  app.use('/api/departments', departmentsRoutes);
  app.use('/api/doctors', doctorsRoutes);
  app.use('/api/reports', reportsRoutes);
  app.use('/api/users', usersRoutes);
  app.use('/api/activity-logs', activityLogsRoutes);
  app.use('/api/settings', settingsRoutes);

  app.use('/api/*', (_req, res) => {
    res.status(404).json({ error: { code: 'NOT_FOUND', message: 'API endpoint not found.' } });
  });

  app.use(errorHandler);

  if (env.nodeEnv !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(env.port, '0.0.0.0', () => {
    console.log(
      `Bekoji Primary Hospital server running at http://localhost:${env.port} (${db.dialect} mode)`
    );
  });
}

startServer().catch((err) => {
  console.error('Failed to start Bekoji Hospital server:', err);
  process.exit(1);
});
