import path from 'node:path';
import cookieParser from 'cookie-parser';
import express from 'express';
import { csrfOriginGuard } from './src/server/auth.ts';
import { apiRouter } from './src/server/routes.ts';

async function startServer() {
  const app = express();
  const port = Number(process.env.PORT ?? 3000);
  const isProd = process.env.NODE_ENV === 'production';

  app.set('trust proxy', true);
  app.use(express.json({ limit: '15mb' }));
  app.use(cookieParser());

  app.use('/api', csrfOriginGuard, apiRouter);

  if (isProd) {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`NAU ExamPro server listening on http://0.0.0.0:${port}`);
  });
}

startServer();
