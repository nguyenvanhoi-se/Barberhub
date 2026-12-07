import 'dotenv/config';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';
import { createApp } from './app.js';
import { connectDatabase } from './config/database.js';
import { expireBookingHolds } from './services/schedule.js';

async function start() {
  if (Buffer.byteLength(process.env.JWT_SECRET ?? '') < 32) throw new Error('JWT_SECRET cần tối thiểu 32 byte.');
  const port = Number(process.env.PORT || 5000);
  const frontend = new URL('../frontend/dist/', import.meta.url);
  const frontendDir = process.argv.includes('--serve-frontend') ? fileURLToPath(frontend) : undefined;
  if (frontendDir && !existsSync(new URL('index.html', frontend))) throw new Error('Thiếu bản build frontend. Chạy npm run build ở thư mục gốc.');
  if (!frontendDir && process.env.NODE_ENV === 'production' && !process.env.CLIENT_URL) throw new Error('Thiếu biến CLIENT_URL.');

  const serviceOrigins = process.env.RENDER_EXTERNAL_URL
    ? [process.env.RENDER_EXTERNAL_URL] : [`http://localhost:${port}`, `http://127.0.0.1:${port}`];
  const clientUrl = frontendDir ? [...serviceOrigins, process.env.CLIENT_URL].filter(Boolean).join(',') : undefined;
  const app = createApp({ clientUrl, frontendDir, trustProxy: process.env.RENDER === 'true' ? 1 : false });
  await connectDatabase(process.env.MONGODB_URI);
  await expireBookingHolds();
  const expiry = setInterval(() => {
    expireBookingHolds().catch(() => console.error('Không thể giải phóng lịch giữ chỗ đã hết hạn.'));
  }, 60000);
  expiry.unref();
  const server = app.listen(port, '0.0.0.0', () => console.log(`${frontendDir ? 'BarberHub' : 'BarberHub API'} đang chạy ở cổng ${port}.`));
  server.on('error', async error => {
    console.error('Không thể mở cổng HTTP:', error.code);
    await mongoose.disconnect();
    process.exitCode = 1;
  });
  for (const signal of ['SIGTERM', 'SIGINT']) {
    process.once(signal, () => server.close(async () => { await mongoose.disconnect(); }));
  }
}

start().catch(async error => {
  const configError = /^Thiếu biến|^Thiếu bản build|^JWT_SECRET|^MongoDB phải/.test(error.message);
  console.error(configError ? error.message : `Không thể khởi động API. Kiểm tra cấu hình và kết nối MongoDB (${error.name}).`);
  await mongoose.disconnect();
  process.exitCode = 1;
});
