import 'dotenv/config';
import bcrypt from 'bcrypt';
import mongoose from 'mongoose';
import { connectDatabase } from '../config/database.js';
import { email, password } from '../controllers/accounts.js';
import { User } from '../models/index.js';
import { check, cleanText, fold } from '../utils/rules.js';

async function createAdmin() {
  const name = cleanText(process.env.ADMIN_NAME || 'Quản trị BarberHub', 100);
  const address = email(process.env.ADMIN_EMAIL);
  const secret = password(process.env.ADMIN_PASSWORD);
  await connectDatabase(process.env.MONGODB_URI);
  const existing = await User.findOne({ email: address });
  if (existing) {
    check(existing.role === 'admin' && existing.active, 'Email đã được dùng bởi tài khoản khác hoặc tài khoản đã ngừng hoạt động.');
    console.log('Tài khoản quản trị đã tồn tại.');
    return;
  }
  await User.create({
    name, email: address, role: 'admin', password: await bcrypt.hash(secret, 12), search: fold(`${name} ${address}`)
  });
  console.log('Đã tạo tài khoản quản trị.');
}

createAdmin().catch(error => {
  console.error(error.status ? error.message : `Không thể tạo tài khoản quản trị (${error.name}).`);
  process.exitCode = 1;
}).finally(() => mongoose.disconnect());
