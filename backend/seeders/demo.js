import 'dotenv/config';
import { createHash } from 'node:crypto';
import bcrypt from 'bcrypt';
import mongoose from 'mongoose';
import { connectDatabase } from '../config/database.js';
import { Appointment, Attendance, CashEntry, Category, Hairstyle, Invoice, Leave, Movement, PayAdjustment, Product, Promotion, Review, Service, Settings, Shift, Slot, Supplier, User } from '../models/index.js';
import { password } from '../controllers/accounts.js';
import { transaction } from '../services/schedule.js';
import { addDays, check, fold, today, utc } from '../utils/rules.js';

const key = name => new mongoose.Types.ObjectId(createHash('sha256').update(`barberhub-demo-v1/${name}`).digest('hex').slice(0, 24));
const insert = (Model, name, data, session) => Model.updateOne({ _id: key(name) },
  { $setOnInsert: data }, { upsert: true, session, timestamps: false });

async function seed() {
  check(process.env.NODE_ENV !== 'production', 'Chỉ chạy Seeder trên database demo với NODE_ENV=development.');
  const hash = await bcrypt.hash(password(process.env.DEMO_PASSWORD), 12);
  await connectDatabase(process.env.MONGODB_URI);
  const day = today();
  const hours = Array.from({ length: 7 }, (_, weekday) => ({ weekday, open: '09:00', close: '20:00' }));
  const services = [
    ['cut', 'Cắt tóc nam', 'Cắt và tạo kiểu theo dáng mặt và chất tóc.', 120000, 30, 'hair'],
    ['beard', 'Tỉa râu', 'Chỉnh đường viền và độ dài của râu.', 70000, 20, 'hair'],
    ['wash', 'Gội đầu thư giãn', 'Gội, massage da đầu và sấy tạo kiểu.', 65000, 20, 'hair'],
    ['style', 'Uốn tạo kiểu', 'Tư vấn và uốn tạo nếp phù hợp với chất tóc.', 390000, 90, 'hair'],
    ['combo', 'Combo cắt tóc và tỉa râu', 'Kết hợp cắt tóc, tạo kiểu và chỉnh râu trong một lần hẹn.', 170000, 50, 'combos', ['cut', 'beard']]
  ];
  const people = [
    ['admin', 'Quản trị BarberHub', 'admin'], ['desk', 'Hà Anh', 'receptionist'], ['desk2', 'Minh Thư', 'receptionist'],
    ['barber1', 'Minh Khang', 'barber', 'Cắt cổ điển, tạo kiểu và fade.', ['cut', 'beard', 'wash']],
    ['barber2', 'Phúc Lâm', 'barber', 'Uốn và tạo nếp cho tóc nam.', ['cut', 'wash', 'style']],
    ['barber3', 'Tuấn Vũ', 'barber', 'Cắt ngắn, chỉnh râu và tạo đường viền.', ['cut', 'beard', 'wash', 'style']],
    ['customer', 'Anh Nam', 'customer'], ['customer2', 'Hải Minh', 'customer'], ['customer3', 'Quang Huy', 'customer']
  ];
  await transaction(async session => {
    await Settings.updateOne({ key: 'shop', configured: { $ne: true }, name: 'BarberHub', hours: { $size: 0 }, address: '', description: '' }, {
      name: 'BarberHub', address: '12 Đường Mẫu, Quận 3, TP. Hồ Chí Minh (demo)',
      description: 'Tiệm cắt tóc nam với các dịch vụ cắt, tạo kiểu, chỉnh râu và chăm sóc tóc. Chọn dịch vụ và giữ chỗ theo lịch của thợ.',
      email: 'hello@barberhub.example', hours, configured: true,
      tiers: [{ min: 0, name: 'Thành viên', perk: 'Tích và đổi điểm trên hóa đơn.' },
        { min: 100, name: 'Hạng Đồng', perk: 'Theo dõi ưu đãi dành cho thành viên.' },
        { min: 250, name: 'Hạng Vàng', perk: 'Theo dõi ưu đãi dành cho thành viên.' }]
    }, { session });
    for (const [code, name] of [['hair', 'Cắt tóc và chăm sóc'], ['combos', 'Combo']]) {
      await insert(Category, code, { name, search: fold(name), createdAt: new Date() }, session);
    }
    const hairstyles = [
      ['fade', 'Taper fade', 'Hai bên được tỉa gọn, giữ độ phồng tự nhiên phía trên.'],
      ['short', 'Tóc ngắn tỉa gọn', 'Kiểu cắt gọn nhẹ, thuận tiện khi tạo kiểu mỗi ngày.'],
      ['sweep', 'Tóc vuốt phồng', 'Phần mái vuốt lên tạo độ phồng và đường nét rõ.']
    ];
    for (const [index, [imagePreset, name, description]] of hairstyles.entries()) {
      await insert(Hairstyle, `hairstyle/${imagePreset}`, {
        imagePreset, name, description, featuredOrder: index + 1, search: fold(name), createdAt: new Date()
      }, session);
    }
    for (const [code, name, description, price, duration, category, components = []] of services) {
      await insert(Service, code, { name, description, price, duration, category: key(category), search: fold(name),
        components: components.map(key), createdAt: new Date() }, session);
    }
    for (const [code, name, role, bio = '', skills = []] of people) {
      const email = `${code}@barberhub.example`;
      await insert(User, code, {
        name, role, email, password: hash, search: fold(`${name} ${email}`), bio, skills: skills.map(key),
        baseSalary: role === 'barber' ? 7500000 : role === 'receptionist' ? 6500000 : 0,
        commissionRate: role === 'barber' ? 25 : 0, allowance: role === 'customer' ? 0 : 500000, createdAt: new Date()
      }, session);
      if (!['barber', 'receptionist'].includes(role)) continue;
      for (let offset = -10; offset <= 28; offset++) {
        const date = addDays(day, offset);
        const criteria = { employee: key(code), day: date };
        const existing = await Shift.exists(criteria).session(session);
        if (!existing) {
          await insert(Shift, `shift/${code}/${date}`, { ...criteria, start: 540, end: 1200, createdAt: utc(date) }, session);
        }
      }
    }
    await insert(Supplier, 'supplier', { name: 'Vật tư tóc Mẫu', search: 'vat tu toc mau', note: 'Nhà cung cấp dùng thử.' }, session);
    for (const [code, name, kind, price, balance, lowStock] of [
      ['wax', 'Sáp tạo kiểu', 'retail', 160000, 28, 5], ['spray', 'Xịt giữ nếp', 'retail', 140000, 4, 6],
      ['towel', 'Khăn lau tiêu hao', 'supply', 0, 40, 10]
    ]) {
      await insert(Product, code, { sku: `DEMO-${code.toUpperCase()}`, name, kind, price, stock: balance, lowStock,
        description: { wax: 'Tạo nếp linh hoạt cho tóc ngắn.', spray: 'Giữ kiểu tóc sau khi sấy và tạo nếp.' }[code] ?? '',
        unit: { wax: 'hộp', spray: 'chai', towel: 'cái' }[code], search: fold(`${name} DEMO-${code}`) }, session);
      await insert(Movement, `receipt/${code}`, {
        product: key(code), supplier: key('supplier'), actor: key('admin'), kind: 'receipt', balance,
        delta: balance, unitCost: price ? Math.round(price * 0.6) : 5000, day, createdAt: utc(day, 540)
      }, session);
    }
    await insert(Promotion, 'welcome', {
      name: 'Ưu đãi dùng thử', code: 'BARBERDEMO', kind: 'percent', amount: 10, minimum: 100000, cap: 40000,
      startDay: day, endDay: addDays(day, 180), limit: 150, search: 'uu dai dung thu barberdemo'
    }, session);
    const line = { service: key('cut'), name: 'Cắt tóc nam', duration: 30 };
    for (let index = 0; index < 8; index++) {
      const date = addDays(day, -index - 1);
      const demo = `history/${index}`;
      if (await Invoice.exists({ _id: key(demo) }).session(session)) continue;
      const barber = key(`barber${index % 3 + 1}`);
      const start = utc(date, 640);
      const end = utc(date, 670);
      const paidAt = utc(date, 675);
      await insert(Appointment, demo, {
        customer: key('customer'), customerName: 'Anh Nam', search: 'anh nam', barber, services: [line],
        day: date, start, end, arrivedAt: start, serviceStartedAt: start, completedAt: end, status: 'completed', createdAt: start
      }, session);
      await insert(Invoice, demo, {
        code: `BH-DEMO-${index + 1}`, requestId: demo, actor: key('desk'), appointment: key(demo), customer: key('customer'),
        customerName: 'Anh Nam', search: 'anh nam', barber, subtotal: 120000, total: 120000, commission: 30000,
        items: [{ kind: 'service', item: key('cut'), name: line.name, unitPrice: 120000, quantity: 1 }],
        status: 'paid', paymentMethod: index % 2 ? 'cash' : 'transfer', paidBy: key('desk'), paidAt, pointsEarned: 12, createdAt: paidAt
      }, session);
      await User.updateOne({ _id: key('customer') }, { $inc: { points: 12, lifetimePoints: 12 } }, { session });
      if (index < 2) await insert(Review, demo, {
        appointment: key(demo), customer: key('customer'), barber, customerName: 'Nam',
        services: [line].map(({ service, name }) => ({ service, name })), serviceRating: 5, barberRating: 5,
        comment: 'Nội dung đánh giá dùng thử.', hidden: true, createdAt: paidAt
      }, session);
      await insert(Attendance, demo, {
        shift: key(`shift/barber${index % 3 + 1}/${date}`), employee: barber, day: date,
        checkIn: utc(date, 540), checkOut: utc(date, 1200), createdAt: utc(date, 540)
      }, session);
    }
    if (!await Appointment.exists({ _id: key('upcoming') }).session(session)) {
      const upcoming = addDays(day, 1);
      const start = utc(upcoming, 600);
      await insert(Appointment, 'upcoming', {
        barber: key('barber1'), day: upcoming, start, end: utc(upcoming, 630), status: 'pending', locked: true,
        customer: key('customer'), customerName: 'Anh Nam', search: 'anh nam', services: [line], createdAt: new Date()
      }, session);
      await Slot.insertMany(Array.from({ length: 6 }, (_, i) => ({
        appointment: key('upcoming'), barber: key('barber1'), at: utc(upcoming, 600 + i * 5)
      })), { session });
    }
    await insert(Appointment, 'walkin', {
      source: 'walkin', customerName: 'Khách dùng thử', search: 'khach dung thu', day, status: 'arrived',
      arrivedAt: new Date(), services: [line], createdAt: new Date()
    }, session);
    const billingDay = addDays(day, -1);
    const serviceStart = utc(billingDay, 865);
    const serviceEnd = utc(billingDay, 895);
    await insert(Appointment, 'awaiting-invoice', {
      source: 'online', customer: key('customer3'), customerName: 'Quang Huy', search: 'quang huy',
      barber: key('barber2'), services: [line], day: billingDay, start: serviceStart, end: serviceEnd,
      arrivedAt: serviceStart, serviceStartedAt: serviceStart, completedAt: serviceEnd, status: 'completed', createdAt: serviceStart
    }, session);
    await insert(Leave, 'leave', {
      employee: key('barber2'), day: addDays(day, 3), status: 'pending', reason: 'Việc cá nhân (demo).', createdAt: new Date()
    }, session);
    await insert(PayAdjustment, 'bonus', { employee: key('barber1'), month: day.slice(0, 7), bonus: 150000, allowance: 0 }, session);
    await insert(CashEntry, 'expense', {
      kind: 'expense', category: 'Điện và nước', amount: 240000, day: addDays(day, -2), actor: key('admin'), createdAt: new Date()
    }, session);
    await insert(CashEntry, 'income', {
      kind: 'income', category: 'Thu khác', amount: 80000, day: addDays(day, -2), actor: key('admin'), createdAt: new Date()
    }, session);
  });
  console.log('Dữ liệu demo đã sẵn sàng. Đăng nhập bằng các địa chỉ @barberhub.example trong README và mật khẩu DEMO_PASSWORD.');
}

seed().catch(error => {
  console.error(error.status ? error.message : `Không thể tạo dữ liệu demo (${error.name}${error.code ? `, mã ${error.code}` : ''}).`);
  process.exitCode = 1;
}).finally(() => mongoose.disconnect());
