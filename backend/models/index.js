import mongoose from 'mongoose';
import { roles, appointmentStates } from '../utils/rules.js';

const { Schema, model } = mongoose;
const ref = name => ({ type: Schema.Types.ObjectId, ref: name });
const text = { type: String, default: '' };
const money = { type: Number, default: 0, min: 0 };
const active = { type: Boolean, default: true };
// Mongoose theo dõi subdocument trong transaction dù chúng dùng version của document cha.
const embedded = fields => new Schema(fields, { _id: false, versionKey: false });
const image = embedded({ url: String, publicId: String });
const appointmentLine = embedded({ service: ref('Service'), name: String, duration: Number, price: Number });
const bookingPayment = embedded({
  status: { type: String, enum: ['unpaid', 'review', 'paid'] }, amount: money,
  expiresAt: Date, submittedAt: Date, confirmedAt: Date, confirmedBy: ref('User'),
  refundedAt: Date, refundedBy: ref('User'), refundReason: text, note: text,
  qr: image, bankName: text, bankAccount: text, accountName: text
});
const reviewLine = embedded({ service: ref('Service'), name: String });
const invoiceLine = embedded({ kind: String, item: Schema.Types.ObjectId, name: String, unitPrice: Number, quantity: Number });
const weeklyHours = embedded({ weekday: Number, open: String, close: String });
const memberTier = embedded({ name: String, min: Number, perk: String });
function define(name, fields, indexes = []) {
  const schema = new Schema(fields, { timestamps: true, strict: 'throw', toJSON: { versionKey: false } });
  for (const [keys, options] of indexes) schema.index(keys, options);
  return model(name, schema);
}

export const User = define('User', {
  name: { type: String, required: true }, email: { type: String, unique: true, required: true },
  password: { type: String, required: true, select: false }, tokenVersion: { type: Number, default: 0 },
  temporaryPasswordExpiresAt: Date,
  role: { type: String, enum: roles, default: 'customer' }, active, phone: text, note: text,
  bio: text, image, skills: [ref('Service')], baseSalary: money, allowance: money,
  commissionRate: { ...money, max: 100 }, points: money, lifetimePoints: money,
  search: text, scheduleVersion: money
}, [[{ role: 1, active: 1 }], [{ phone: 1 }]]);
export const Category = define('Category', { name: { type: String, required: true }, description: text, search: text, active });
export const Hairstyle = define('Hairstyle', {
  name: { type: String, required: true }, description: text, search: text, active, image,
  imagePreset: text, featuredOrder: money
});
export const PasswordHelp = define('PasswordHelp', {
  phone: { type: String, unique: true, required: true }, handledAt: Date, handledBy: ref('User'), customer: ref('User'), expiresAt: Date
}, [[{ expiresAt: 1 }, { expireAfterSeconds: 0 }]]);
export const Service = define('Service', {
  name: { type: String, required: true }, category: ref('Category'), description: text, image,
  price: money, duration: { type: Number, required: true, min: 5 }, components: [ref('Service')], search: text, active
}, [[{ category: 1, active: 1 }]]);
export const Shift = define('Shift', {
  employee: { ...ref('User'), required: true }, day: String, start: Number, end: Number
}, [[{ employee: 1, day: 1, start: 1 }, { unique: true }]]);
export const Leave = define('Leave', {
  employee: { ...ref('User'), required: true }, day: String, reason: text,
  status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending' }
}, [[{ employee: 1, day: 1 }, { unique: true }]]);
export const Attendance = define('Attendance', {
  shift: { ...ref('Shift'), required: true, unique: true }, employee: ref('User'), day: String, checkIn: Date, checkOut: Date
}, [[{ employee: 1, day: 1 }]]);
export const Appointment = define('Appointment', {
  source: { type: String, enum: ['online', 'walkin'], default: 'online' },
  customer: ref('User'), barber: ref('User'), services: [appointmentLine],
  day: String, start: Date, end: Date, arrivedAt: Date, serviceStartedAt: Date, completedAt: Date,
  status: { type: String, enum: appointmentStates, default: 'pending' }, note: text, customerName: text, search: text,
  locked: { type: Boolean, default: false }, payment: bookingPayment, paymentExpiredAt: Date, requestId: String
}, [[{ customer: 1, start: -1 }], [{ barber: 1, day: 1, status: 1 }], [{ day: 1, status: 1, arrivedAt: 1 }],
  [{ 'payment.status': 1, 'payment.expiresAt': 1, locked: 1 }], [{ 'payment.confirmedAt': 1 }], [{ 'payment.refundedAt': 1 }],
  [{ customer: 1, requestId: 1 }, { unique: true, partialFilterExpression: { requestId: { $type: 'string' } } }]]);
export const Slot = define('Slot', {
  barber: { ...ref('User'), required: true }, at: { type: Date, required: true }, appointment: ref('Appointment')
}, [[{ barber: 1, at: 1 }, { unique: true }], [{ appointment: 1 }]]);
export const Supplier = define('Supplier', { name: String, phone: text, email: text, address: text, note: text, active, search: text });
export const Product = define('Product', {
  name: String, sku: { type: String, unique: true }, kind: { type: String, enum: ['retail', 'supply'] },
  unit: String, price: money, stock: money, lowStock: money, active, image, search: text, description: text
});
export const Movement = define('Movement', {
  product: ref('Product'), supplier: ref('Supplier'), invoice: ref('Invoice'), actor: ref('User'), requestId: String,
  kind: { type: String, enum: ['receipt', 'issue', 'count', 'sale'] },
  delta: Number, balance: Number, unitCost: money, note: text, day: String
}, [[{ product: 1, createdAt: -1 }], [{ supplier: 1, createdAt: -1 }],
  [{ actor: 1, requestId: 1 }, { unique: true, partialFilterExpression: { requestId: { $type: 'string' } } }]]);
export const Promotion = define('Promotion', {
  name: String, code: { type: String, unique: true }, kind: { type: String, enum: ['percent', 'fixed'] },
  amount: money, minimum: money, cap: money, startDay: String, endDay: String,
  limit: money, used: money, active, search: text
});
export const Invoice = define('Invoice', {
  code: { type: String, unique: true }, requestId: String, actor: ref('User'), appointment: ref('Appointment'),
  customer: ref('User'), customerName: text, barber: ref('User'), search: text,
  items: [invoiceLine],
  subtotal: money, promotion: ref('Promotion'), promoCode: text, discount: money,
  pointsUsed: money, pointDiscount: money, pointsEarned: money, tip: money, total: money,
  commission: money, prepaid: money, status: { type: String, enum: ['unpaid', 'paid', 'void'], default: 'unpaid' },
  paidAt: Date, paymentMethod: { type: String, enum: ['cash', 'transfer'] }, paidBy: ref('User'),
  cancelReason: text
}, [
  [{ appointment: 1 }, { unique: true, partialFilterExpression: { appointment: { $type: 'objectId' }, status: { $in: ['unpaid', 'paid'] } } }],
  [{ actor: 1, requestId: 1 }, { unique: true }],
  [{ status: 1, paidAt: -1 }], [{ customer: 1, paidAt: -1 }], [{ barber: 1, status: 1, paidAt: -1 }]
]);
export const CashEntry = define('CashEntry', {
  kind: { type: String, enum: ['income', 'expense'] }, category: String, amount: money,
  day: String, note: text, actor: ref('User'), requestId: String, voided: { type: Boolean, default: false }
}, [[{ day: 1, voided: 1 }],
  [{ actor: 1, requestId: 1 }, { unique: true, partialFilterExpression: { requestId: { $type: 'string' } } }]]);
export const PayAdjustment = define('PayAdjustment', {
  employee: ref('User'), month: String, bonus: money, allowance: money, note: text
}, [[{ employee: 1, month: 1 }, { unique: true }]]);
export const Review = define('Review', {
  appointment: { ...ref('Appointment'), unique: true }, customer: ref('User'), barber: ref('User'),
  customerName: String, services: [reviewLine],
  serviceRating: Number, barberRating: Number, comment: text, reply: text, hidden: { type: Boolean, default: false }
});
export const Settings = define('Settings', {
  key: { type: String, unique: true, default: 'shop' }, name: { type: String, default: 'BarberHub' },
  configured: { type: Boolean, default: false },
  description: text, address: text, phone: text, email: text, logo: image, banner: image,
  hours: [weeklyHours], holidays: [String],
  bankCode: text, bankAccount: text, bankName: text, accountName: text,
  bookingQr: image, facebook: text, instagram: text, tiktok: text,
  cancelHours: { ...money, default: 2 }, earnEvery: { ...money, default: 10000 },
  pointValue: { ...money, default: 1000 }, tiers: [memberTier]
});

export async function settings(session) {
  const shop = await Settings.findOne({ key: 'shop' }).session(session ?? null);
  return shop ?? new Settings();
}

export async function initializeShop() {
  await Settings.updateOne({ key: 'shop' }, { $setOnInsert: { key: 'shop' } }, { upsert: true });
}

export const models = [User, Category, Service, Shift, Leave, Attendance, Appointment, Slot, Supplier,
  Product, Movement, Promotion, Invoice, CashEntry, PayAdjustment, Review, Settings, Hairstyle, PasswordHelp];
