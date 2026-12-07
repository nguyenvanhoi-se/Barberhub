import { Appointment, CashEntry, Invoice, Movement, Product, Review, Settings, settings } from '../models/index.js';
import { addDays, appointmentStates, check, choice, cleanText, fold, id, integer, isoDay, list, minutes, page, search, today, utc } from '../utils/rules.js';
import { expireBookingHolds, lockSchedule, opening, transaction } from '../services/schedule.js';

function safePattern(value) {
  return cleanText(value, 100).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export async function appointmentList(req, res) {
  await expireBookingHolds();
  const filter = {};
  if (req.user.role === 'customer') filter.customer = req.user._id;
  if (req.user.role === 'barber') filter.barber = req.user._id;
  if (req.query.day) filter.day = isoDay(req.query.day);
  if (req.query.barber && ['admin', 'receptionist'].includes(req.user.role)) filter.barber = id(req.query.barber);
  if (req.query.status) filter.status = choice(req.query.status, appointmentStates);
  if (req.query.payment && req.user.role === 'admin') {
    filter['payment.status'] = choice(req.query.payment, ['unpaid', 'review', 'paid']);
    filter['payment.refundedAt'] = { $exists: false };
  }
  if (req.query.q) filter.$or = [search(req.query), { customerName: { $regex: safePattern(req.query.q), $options: 'i' } }];
  const queue = req.query.queue === 'true';
  if (queue) {
    filter.status = { $in: ['arrived', 'serving'] };
    filter.day = req.query.day ? isoDay(req.query.day) : today();
  }
  const { page: number, limit, skip } = page(req.query);
  const [items, total, shop] = await Promise.all([
    Appointment.find(filter).populate('barber', 'name').sort(queue ? { arrivedAt: 1, _id: 1 } : { day: -1, start: -1, createdAt: -1 })
      .skip(skip).limit(limit).lean(),
    Appointment.countDocuments(filter), settings()
  ]);
  const keys = items.map(item => item._id);
  const [invoices, reviews] = await Promise.all([
    req.user.role === 'barber' ? [] : Invoice.find({ appointment: { $in: keys }, status: { $ne: 'void' } })
      .select('_id appointment status').lean(),
    req.user.role === 'customer' ? Review.find({ appointment: { $in: keys }, customer: req.user._id }).select('_id appointment').lean() : []
  ]);
  res.json({ items: items.map(({ payment, requestId, ...item }) => ({
    ...item, ...(payment && req.user.role !== 'barber' && { payment: {
      status: payment.status, amount: payment.amount, expiresAt: payment.expiresAt, refundedAt: payment.refundedAt,
      submittedAt: payment.submittedAt, confirmedAt: payment.confirmedAt
    } }), invoice: invoices.find(invoice => String(invoice.appointment) === String(item._id)),
    reviewed: reviews.some(review => String(review.appointment) === String(item._id))
  })), total, page: number, limit, cancelHours: shop.cancelHours });
}

export async function invoiceList(req, res) {
  const filter = req.user.role === 'customer' ? { customer: req.user._id, status: 'paid' } : {};
  if (req.user.role !== 'customer' && req.query.status) filter.status = choice(req.query.status, ['paid', 'unpaid', 'void']);
  if (req.query.q) filter.$or = [search(req.query), ...['code', 'customerName'].map(field => ({
    [field]: { $regex: safePattern(req.query.q), $options: 'i' }
  }))];
  res.json(await list(Invoice, filter, req.query));
}

export async function invoiceDetail(req, res) {
  const filter = { _id: id(req.params.id) };
  if (req.user.role === 'customer') Object.assign(filter, { customer: req.user._id, status: 'paid' });
  const invoice = await Invoice.findOne(filter).populate('barber', 'name');
  check(invoice, 'Không tìm thấy hóa đơn.', 404);
  const shop = await settings();
  const { name, address, phone, bankCode, bankAccount, bankName, accountName, logo } = shop;
  const bank = req.user.role !== 'customer' ? { bankCode, bankAccount, bankName, accountName } : {};
  res.json({ invoice, shop: { name, address, phone, logo, ...bank } });
}

export async function movementList(req, res) {
  const filter = {};
  if (req.query.product) filter.product = id(req.query.product);
  if (req.query.supplier) filter.supplier = id(req.query.supplier);
  if (req.query.kind) filter.kind = choice(req.query.kind, ['receipt', 'issue', 'count', 'sale']);
  const result = await list(Movement, filter, req.query);
  await Movement.populate(result.items, [{ path: 'product', select: 'name sku unit' }, { path: 'supplier', select: 'name' }, { path: 'actor', select: 'name' }]);
  res.json(result);
}

export async function cashList(req, res) {
  const filter = {};
  if (req.query.kind) filter.kind = choice(req.query.kind, ['income', 'expense']);
  if (req.query.from || req.query.to) filter.day = reportDays(req.query).labels;
  if (req.query.q) filter.category = { $regex: safePattern(req.query.q), $options: 'i' };
  res.json(await list(CashEntry, filter, req.query));
}

export async function saveCash(req, res) {
  const data = req.body;
  const day = isoDay(data.day);
  check(day <= today(), 'Giao dịch không thể ghi vào ngày tương lai.');
  const record = {
    kind: choice(data.kind, ['income', 'expense']), category: cleanText(data.category, 100),
    amount: integer(data.amount, 1), day, note: cleanText(data.note ?? '', 500, false), actor: req.user._id
  };
  if (data.requestId === undefined) return res.status(201).json(await CashEntry.create(record));
  const filter = { actor: req.user._id, requestId: cleanText(data.requestId, 80) };
  try {
    const now = new Date();
    const result = await CashEntry.findOneAndUpdate(filter, { $setOnInsert: { ...record, createdAt: now, updatedAt: now } },
      { upsert: true, new: true, timestamps: false });
    res.status(201).json(result);
  } catch (error) {
    if (error.code !== 11000) throw error;
    res.status(201).json(await CashEntry.findOne(filter));
  }
}

export async function voidCash(req, res) {
  const record = await CashEntry.findOneAndUpdate({ _id: id(req.params.id), voided: false }, { voided: true }, { new: true });
  check(record, 'Khoản thu chi đã hủy hoặc không tồn tại.', 409);
  res.json(record);
}

export async function reviewList(req, res) {
  const filter = {};
  if (req.query.hidden === 'true' || req.query.hidden === 'false') filter.hidden = req.query.hidden === 'true';
  const result = await list(Review, filter, req.query);
  await Review.populate(result.items, { path: 'barber', select: 'name' });
  res.json(result);
}

export async function moderateReview(req, res) {
  const data = {};
  if (typeof req.body.hidden === 'boolean') data.hidden = req.body.hidden;
  if (req.body.reply !== undefined) data.reply = cleanText(req.body.reply, 800, false);
  check(Object.keys(data).length, 'Vui lòng chọn nội dung cần cập nhật.');
  const review = await Review.findByIdAndUpdate(id(req.params.id), data, { new: true });
  check(review, 'Không tìm thấy đánh giá.', 404);
  res.json(review);
}

export async function publicReviews(req, res) {
  const result = await list(Review, { hidden: false }, req.query, 'serviceRating barberRating comment reply customerName services barber createdAt');
  await Review.populate(result.items, { path: 'barber', select: 'name' });
  res.json(result);
}

export async function shopSettings(_req, res) {
  res.json(await settings());
}

export async function saveSettings(req, res) {
  const body = req.body;
  check(Array.isArray(body.hours) && body.hours.length <= 7, 'Giờ hoạt động không hợp lệ.');
  const hours = body.hours.map(item => {
    check(item && typeof item === 'object', 'Khung giờ hoạt động không hợp lệ.');
    const weekday = integer(item.weekday, 0, 6);
    check(minutes(item.close) > minutes(item.open), 'Giờ đóng cửa phải sau giờ mở cửa.');
    return { weekday, open: item.open, close: item.close };
  });
  check(new Set(hours.map(item => item.weekday)).size === hours.length, 'Mỗi ngày chỉ có một khung giờ hoạt động.');
  check(Array.isArray(body.holidays) && body.holidays.length <= 365, 'Danh sách ngày nghỉ không hợp lệ.');
  const holidays = [...new Set(body.holidays.map(isoDay))];
  check(Array.isArray(body.tiers) && body.tiers.length <= 12, 'Danh sách hạng không hợp lệ.');
  const tiers = body.tiers.map(item => {
    check(item && typeof item === 'object', 'Hạng thành viên không hợp lệ.');
    return { name: cleanText(item.name, 60), min: integer(item.min, 0, 100_000_000), perk: cleanText(item.perk ?? '', 250, false) };
  });
  check(new Set(tiers.map(item => item.min)).size === tiers.length, 'Mốc điểm của các hạng phải khác nhau.');
  const fields = ['description', 'address', 'phone', 'email', 'bankCode', 'bankAccount', 'bankName', 'accountName'];
  const data = Object.fromEntries(fields.map(field => [field, cleanText(body[field] ?? '', field === 'description' ? 1500 : 200, false)]));
  check(!data.bankAccount || /^\d{4,19}$/.test(data.bankAccount), 'Số tài khoản ngân hàng không hợp lệ.');
  check(!data.bankCode || /^[A-Za-z0-9]{2,30}$/.test(data.bankCode), 'Mã ngân hàng không hợp lệ.');
  check(![data.bankAccount, data.bankCode, data.bankName, data.accountName].some(Boolean)
    || (data.bankAccount && data.accountName && (data.bankCode || data.bankName)), 'Cần điền tên hoặc mã ngân hàng, số tài khoản và chủ tài khoản.');
  for (const network of ['facebook', 'instagram', 'tiktok']) {
    if (body[network] === undefined) continue;
    const value = cleanText(body[network], 250, false);
    if (value) {
      const url = URL.parse(value);
      const domain = `${network}.com`;
      check(url?.protocol === 'https:' && !url.username && !url.password &&
        (url.hostname === domain || url.hostname.endsWith(`.${domain}`)), 'Đường dẫn mạng xã hội không hợp lệ.');
    }
    data[network] = value;
  }
  const updated = await transaction(async session => {
    const shop = await lockSchedule(session);
    const scheduleChanged = JSON.stringify(shop.hours) !== JSON.stringify(hours) || JSON.stringify(shop.holidays) !== JSON.stringify(holidays);
    if (scheduleChanged) {
      const affected = await Appointment.find({ locked: true, day: { $gte: today() } }).select('day start end').session(session);
      check(affected.every(item => {
        const range = opening({ hours, holidays }, item.day);
        return range && item.start >= utc(item.day, range[0]) && item.end <= utc(item.day, range[1]);
      }), 'Giờ mới xung đột với lịch đã đặt. Hãy xử lý các lịch hẹn liên quan trước.', 409);
    }
    return shop.set({
      ...data, hours, holidays, tiers, configured: true, name: cleanText(body.name, 120),
      cancelHours: integer(body.cancelHours ?? 2, 0, 168), earnEvery: integer(body.earnEvery ?? 10000),
      pointValue: integer(body.pointValue ?? 1000)
    }).save({ session });
  });
  res.json(updated);
}

function reportDays(query) {
  const from = query.from ? isoDay(query.from) : addDays(today(), -13);
  const to = query.to ? isoDay(query.to) : today();
  check(from <= to && to <= addDays(from, 365), 'Khoảng báo cáo phải nằm trong 366 ngày.');
  return { from, to, labels: { $gte: from, $lte: to }, dates: { $gte: utc(from), $lt: utc(addDays(to, 1)) } };
}

export async function dashboard(req, res) {
  const range = reportDays(req.query);
  const invoiceFilter = { status: 'paid', paidAt: range.dates };
  await expireBookingHolds();
  const [invoices, appointments, cash, lowStock, stock, receipts, queue, deposits, refunds] = await Promise.all([
    Invoice.find(invoiceFilter).select('paidAt items total subtotal tip barber commission prepaid').populate('barber', 'name').lean(),
    Appointment.aggregate([{ $match: { day: range.labels } }, { $group: { _id: '$status', count: { $sum: 1 } } }]),
    CashEntry.find({ day: range.labels, voided: false }).select('day kind amount category').lean(),
    Product.find({ active: true, $expr: { $lte: ['$stock', '$lowStock'] } }).select('name sku stock lowStock unit').limit(30).lean(),
    Product.aggregate([{ $match: { active: true } }, { $group: { _id: '$kind', stock: { $sum: '$stock' }, items: { $sum: 1 } } }]),
    Movement.aggregate([{ $match: { day: range.labels } }, { $group: {
      _id: '$kind', count: { $sum: 1 }, quantity: { $sum: '$delta' }, value: { $sum: { $multiply: ['$unitCost', '$delta'] } }
    } }]),
    Appointment.countDocuments({ day: today(), status: 'arrived' }),
    Appointment.find({ 'payment.confirmedAt': range.dates }).select('payment.amount').lean(),
    Appointment.find({ 'payment.refundedAt': range.dates }).select('payment.amount').lean()
  ]);
  const chart = new Map();
  for (let day = range.from; day <= range.to; day = addDays(day, 1)) chart.set(day, { day, revenue: 0, income: 0, expense: 0 });
  const byItem = new Map();
  const byBarber = new Map();
  const expenses = new Map();
  let revenue = 0;
  for (const invoice of invoices) {
    const day = today(invoice.paidAt);
    const net = invoice.total - invoice.tip;
    chart.get(day).revenue += net;
    revenue += net;
    const ratio = invoice.subtotal ? net / invoice.subtotal : 0;
    let remaining = net;
    for (const [index, line] of invoice.items.entries()) {
      const key = `${line.kind}/${line.item}`;
      const row = byItem.get(key) ?? { id: key, name: line.name, kind: line.kind, quantity: 0, revenue: 0 };
      const allocation = index === invoice.items.length - 1 ? remaining : Math.min(remaining, Math.round(line.unitPrice * line.quantity * ratio));
      remaining -= allocation;
      row.quantity += line.quantity;
      row.revenue += allocation;
      byItem.set(key, row);
      if (invoice.barber && line.kind === 'service') {
        const key = String(invoice.barber._id);
        const staff = byBarber.get(key) ?? { id: key, name: invoice.barber.name, revenue: 0, commission: 0 };
        staff.revenue += allocation;
        byBarber.set(key, staff);
      }
    }
    if (invoice.barber && byBarber.has(String(invoice.barber._id))) byBarber.get(String(invoice.barber._id)).commission += invoice.commission;
  }
  let income = 0;
  let expense = 0;
  for (const row of cash) {
    chart.get(row.day)[row.kind] += row.amount;
    if (row.kind === 'income') income += row.amount;
    else {
      expense += row.amount;
      const key = fold(row.category);
      const category = expenses.get(key) ?? { name: row.category, amount: 0 };
      category.amount += row.amount;
      expenses.set(key, category);
    }
  }
  const tips = invoices.reduce((sum, invoice) => sum + invoice.tip, 0);
  const prepaidApplied = invoices.reduce((sum, invoice) => sum + (invoice.prepaid || 0), 0);
  const bookingReceipts = deposits.reduce((sum, item) => sum + item.payment.amount, 0);
  const bookingRefunds = refunds.reduce((sum, item) => sum + item.payment.amount, 0);
  res.json({
    from: range.from, to: range.to, revenue, tips, income, expense, prepaidApplied, bookingReceipts, bookingRefunds,
    netCash: revenue + tips + income - expense + bookingReceipts - bookingRefunds - prepaidApplied,
    paidCount: invoices.length, queue, appointments, chart: [...chart.values()],
    byItem: [...byItem.values()].sort((a, b) => b.revenue - a.revenue),
    byBarber: [...byBarber.values()].sort((a, b) => b.revenue - a.revenue),
    expenses: [...expenses.values()].sort((a, b) => b.amount - a.amount), lowStock, stock, receipts
  });
}
