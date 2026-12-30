import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import cors from 'cors';
import { Server as SocketIOServer } from 'socket.io';
import { initDatabase } from './server/config/database.ts';
import { apiRouter } from './server/routes/api.ts';
import { attachSocketServer } from './server/socket.ts';

async function bootstrap() {
  await initDatabase();

  const app = express();
  app.set('trust proxy', 1);

  const server = http.createServer(app);
  const allowedOrigin = true;

  app.use(
    cors({
      origin: allowedOrigin,
      credentials: true,
    })
  );
  app.use(express.json({ limit: '1mb' }));

  const io = new SocketIOServer(server, {
    cors: {
      origin: allowedOrigin,
      credentials: true,
    },
  });
  attachSocketServer(io);

  // API routes
  app.use('/api', apiRouter);

  // Health check
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'ClinicNova' });
  });

  // Centralized error handler
  app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    void _next;
    console.error('[ClinicNova Server Error]', err.message);
    res.status(500).json({ error: 'An unexpected server error occurred.' });
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get(/^(?!\/api\/).*/, (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  server.listen(port, '0.0.0.0', () => {
    console.log(`[ClinicNova] Server listening on http://0.0.0.0:${port}`);
  });
}

bootstrap().catch((err) => {
  console.error('[ClinicNova Fatal Boot Error]', err);
  process.exit(1);
});
