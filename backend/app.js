import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import mongoose from 'mongoose';
import api from './routes/api.js';
import { errors, limit } from './middlewares/access.js';
import { check } from './utils/rules.js';

export function createApp({ clientUrl = process.env.CLIENT_URL || 'http://localhost:5173', trustProxy = false } = {}) {
  const app = express();
  const origins = clientUrl.split(',').map(item => new URL(item.trim()).origin);
  app.disable('x-powered-by');
  app.set('trust proxy', trustProxy);
  app.use(helmet());
  app.use(cors({
    origin(origin, done) { done(null, Boolean(origin && origins.includes(origin))); },
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization']
  }));
  app.use((req, _res, next) => {
    const origin = req.get('origin');
    check(!origin || origins.includes(origin), 'Nguồn gửi yêu cầu không được phép.', 403);
    next();
  });
  app.use(express.json({ limit: '128kb' }));
  app.use((req, _res, next) => {
    req.body ??= {};
    check(req.body && typeof req.body === 'object' && !Array.isArray(req.body), 'Nội dung yêu cầu không hợp lệ.');
    next();
  });
  app.get('/api/health', (_req, res) => {
    const ready = mongoose.connection.readyState === 1;
    res.status(ready ? 200 : 503).json({ status: ready ? 'ok' : 'unavailable' });
  });
  app.use('/api', limit(600, 60000), api);
  app.use((_req, res) => res.status(404).json({ message: 'Không tìm thấy đường dẫn.' }));
  app.use(errors);
  return app;
}
