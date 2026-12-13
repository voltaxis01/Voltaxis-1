import cookieParser from 'cookie-parser';
import dotenv from 'dotenv';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { createAdminRouter } from './server/domains/admin.ts';
import { createAiRouter } from './server/domains/ai.ts';
import { createAuthRouter } from './server/domains/auth.ts';
import { createCommerceRouter } from './server/domains/commerce.ts';
import { createInvestmentRouter } from './server/domains/investment.ts';
import { createPrivacyRouter } from './server/domains/privacy.ts';
import { attachChatWebSocketServer } from './server/lib/chatRealtime.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function bootstrap() {
  const app = express();
  const port = Number(process.env.PORT) || 3000;
  const isProd = process.env.NODE_ENV === 'production';

  app.set('trust proxy', 1);
  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginEmbedderPolicy: false,
      frameguard: false,
    }),
  );
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());

  const apiLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 180,
    standardHeaders: true,
    legacyHeaders: false,
  });
  app.use('/api/', apiLimiter);

  app.get('/api/v1/health', (_req, res) => {
    res.json({
      status: 'ok',
      market: 'FR',
      currency: 'EUR',
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api/v1/auth', createAuthRouter());
  app.use('/api/v1', createCommerceRouter());
  app.use('/api/v1', createInvestmentRouter());
  app.use('/api/v1', createAiRouter());
  app.use('/api/v1', createAdminRouter());
  app.use('/api/v1', createPrivacyRouter());

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Point de terminaison API introuvable.' });
  });

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build introuvable.');
      }
    });
  }

  const httpServer = http.createServer(app);
  attachChatWebSocketServer(httpServer);

  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`VoltAxis server + WS listening on http://0.0.0.0:${port}`);
  });
}

bootstrap().catch((err) => {
  console.error('Failed to start VoltAxis server:', err);
  process.exit(1);
});
