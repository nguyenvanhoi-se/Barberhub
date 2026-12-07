import mongoose from 'mongoose';

export class AppError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function check(condition, message, status = 400) {
  if (!condition) throw new AppError(status, message);
}

export function id(value) {
  check(typeof value === 'string' && mongoose.isObjectIdOrHexString(value), 'Mã bản ghi không hợp lệ.');
  return value.toLowerCase();
}

export function cleanText(value, max = 200, required = true) {
  check(typeof value === 'string' && value.trim().length <= max && (!required || value.trim()),
    `Vui lòng nhập nội dung hợp lệ, tối đa ${max} ký tự.`);
  return value.trim();
}

export function integer(value, min = 0, max = 1_000_000_000) {
  check(Number.isSafeInteger(value) && value >= min && value <= max, `Giá trị phải là số nguyên từ ${min} đến ${max}.`);
  return value;
}

export function choice(value, options) {
  check(options.includes(value), 'Lựa chọn không hợp lệ.');
  return value;
}

export function ids(value, limit = 15) {
  check(Array.isArray(value) && value.length > 0 && value.length <= limit, 'Danh sách lựa chọn không hợp lệ.');
  const result = [...new Set(value.map(id))];
  check(result.length === value.length, 'Danh sách chứa lựa chọn trùng.');
  return result;
}

export function fold(value) {
  return value.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd');
}

export function page(query) {
  const number = Math.min(10000, Math.max(1, Number.parseInt(query.page, 10) || 1));
  const limit = Math.min(100, Math.max(1, Number.parseInt(query.limit, 10) || 12));
  return { page: number, limit, skip: (number - 1) * limit };
}

export async function list(Model, filter, query, fields = '') {
  const { page: number, limit, skip } = page(query);
  const [items, total] = await Promise.all([
    Model.find(filter).select(fields).sort({ createdAt: -1, _id: -1 }).skip(skip).limit(limit).lean(),
    Model.countDocuments(filter)
  ]);
  return { items, total, page: number, limit };
}

export function search(query) {
  if (!query.q) return {};
  return { search: { $regex: fold(cleanText(query.q, 100)).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') } };
}

export const TIME_ZONE = 'Asia/Ho_Chi_Minh';
const dayFormat = new Intl.DateTimeFormat('sv-SE', { timeZone: TIME_ZONE });
export const today = (date = new Date()) => dayFormat.format(date);

export function isoDay(value) {
  check(typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value), 'Ngày không hợp lệ.');
  const date = new Date(`${value}T00:00:00Z`);
  check(!Number.isNaN(+date) && date.toISOString().slice(0, 10) === value, 'Ngày không hợp lệ.');
  return value;
}

export function minutes(value) {
  check(typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value), 'Giờ không hợp lệ.');
  const [hour, minute] = value.split(':').map(Number);
  return hour * 60 + minute;
}

export function timeLabel(value) {
  return `${String(Math.floor(value / 60)).padStart(2, '0')}:${String(value % 60).padStart(2, '0')}`;
}

export function utc(day, minute = 0) {
  return new Date(+new Date(`${isoDay(day)}T00:00:00+07:00`) + minute * 60000);
}

export function addDays(day, count) {
  return today(new Date(+utc(day) + count * 86400000));
}

export function monthBounds(month) {
  check(typeof month === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(month), 'Tháng không hợp lệ.');
  const start = `${month}-01`;
  const end = new Date(`${start}T00:00:00Z`);
  end.setUTCMonth(end.getUTCMonth() + 1);
  return { start, end: end.toISOString().slice(0, 10) };
}

export const roles = ['customer', 'receptionist', 'barber', 'admin'];
export const staffRoles = ['receptionist', 'barber', 'admin'];
export const appointmentStates = ['pending', 'confirmed', 'arrived', 'serving', 'completed', 'cancelled', 'no_show'];
export const settledStates = ['completed', 'cancelled', 'no_show'];

export function tier(points, settings) {
  return [...settings.tiers].sort((a, b) => b.min - a.min).find(item => points >= item.min)
    ?? { name: 'Thành viên', min: 0, perk: '' };
}
