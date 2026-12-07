import bcrypt from 'bcrypt';
import { randomBytes } from 'node:crypto';
import { Appointment, Invoice, PasswordHelp, Review, User, settings } from '../models/index.js';
import { sign } from '../middlewares/access.js';
import { transaction } from '../services/schedule.js';
import { check, cleanText, fold, id, integer, list, search, tier } from '../utils/rules.js';

export function email(value) {
  const result = cleanText(value, 150).toLowerCase();
  check(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(result), 'Email không hợp lệ.');
  return result;
}

export function phone(value) {
  const result = cleanText(value ?? '', 25, false);
  check(!result || /^\+?[\d .()-]{8,22}$/.test(result), 'Số điện thoại không hợp lệ.');
  return result;
}

export function password(value) {
  check(typeof value === 'string' && value.length >= 8 && Buffer.byteLength(value) <= 72,
    'Mật khẩu phải có ít nhất 8 ký tự và tối đa 72 byte.');
  return value;
}

export function recoveryPhone(value) {
  const digits = phone(value).replace(/\D/g, '').replace(/^84(?=\d{9}$)/, '0');
  check(/^0\d{9,10}$/.test(digits), 'Vui lòng nhập số điện thoại Việt Nam hợp lệ.');
  return digits;
}

function matchingPhone(value) {
  const normalized = recoveryPhone(value);
  const rest = [...normalized.slice(1)].join('[ .()-]*');
  const prefix = normalized.length === 10 ? '(?:0|\\+?84)' : '0';
  return { $regex: `^[ .()-]*${prefix}[ .()-]*${rest}[ .()-]*$` };
}

export const accountView = user => ({
  _id: user._id, name: user.name, email: user.email, phone: user.phone, role: user.role,
  active: user.active, bio: user.bio, image: user.image, points: user.points, lifetimePoints: user.lifetimePoints,
  mustChangePassword: Boolean(user.temporaryPasswordExpiresAt)
});

export async function register(req, res) {
  const name = cleanText(req.body.name, 100);
  const mail = email(req.body.email);
  const user = await User.create({
    name, email: mail, phone: phone(req.body.phone), search: fold(`${name} ${mail} ${req.body.phone ?? ''}`),
    password: await bcrypt.hash(password(req.body.password), 12), role: 'customer'
  });
  res.status(201).json({ user: accountView(user), token: sign(user) });
}

export async function login(req, res) {
  const user = await User.findOne({ email: email(req.body.email) }).select('+password');
  const supplied = password(req.body.password);
  const dummy = '$2b$12$5292jFdODxCzOgczEfCCn.uCn0ZegUJY1j4zoTNfGyNIx0TuYUjqO';
  const valid = await bcrypt.compare(supplied, user?.password ?? dummy);
  check(user?.active && valid, 'Email hoặc mật khẩu không đúng.', 401);
  check(!user.temporaryPasswordExpiresAt || user.temporaryPasswordExpiresAt > new Date(),
    'Mật khẩu tạm đã hết hạn. Vui lòng liên hệ cửa hàng.', 401);
  res.json({ user: accountView(user), token: sign(user) });
}

export async function profile(req, res) {
  res.json(accountView(req.user));
}

export async function updateProfile(req, res) {
  const name = cleanText(req.body.name, 100);
  const mobile = phone(req.body.phone);
  req.user.set({ name, phone: mobile, search: fold(`${name} ${req.user.email} ${mobile}`) });
  if (req.user.role === 'barber' && req.body.bio !== undefined) req.user.bio = cleanText(req.body.bio, 800, false);
  await req.user.save();
  res.json(accountView(req.user));
}

export async function changePassword(req, res) {
  const user = await User.findById(req.user._id).select('+password');
  check(await bcrypt.compare(password(req.body.current), user.password), 'Mật khẩu hiện tại không đúng.', 403);
  const nextPassword = password(req.body.password);
  check(!user.temporaryPasswordExpiresAt || req.body.current !== nextPassword,
    'Hãy chọn mật khẩu khác với mật khẩu tạm.');
  const hash = await bcrypt.hash(nextPassword, 12);
  const updated = await User.findOneAndUpdate({ _id: user._id, tokenVersion: req.user.tokenVersion },
    { $set: { password: hash }, $unset: { temporaryPasswordExpiresAt: '' }, $inc: { tokenVersion: 1 } }, { new: true });
  check(updated, 'Phiên đăng nhập đã thay đổi.', 409);
  res.json({ token: sign(updated), user: accountView(updated) });
}

export async function logout(req, res) {
  await User.updateOne({ _id: req.user._id, tokenVersion: req.user.tokenVersion }, { $inc: { tokenVersion: 1 } });
  res.sendStatus(204);
}

export async function customerList(req, res) {
  const filter = { role: 'customer', ...search(req.query) };
  if (req.query.active === 'true' || req.query.active === 'false') filter.active = req.query.active === 'true';
  if (req.user.role === 'receptionist') filter.active = true;
  if (req.query.phone && req.user.role === 'admin') filter.phone = matchingPhone(req.query.phone);
  res.json(await list(User, filter, req.query,
    req.user.role === 'admin' ? 'name email phone active note points lifetimePoints' : 'name email phone active points'));
}

export async function requestPasswordHelp(req, res) {
  const phone = recoveryPhone(req.body.phone);
  const message = { message: 'Nếu số điện thoại khớp với tài khoản, yêu cầu sẽ xuất hiện tại cửa hàng. Vui lòng liên hệ để xác minh.' };
  const account = await User.exists({ role: 'customer', active: true, phone: matchingPhone(phone), email: { $not: /@barberhub\.invalid$/ } });
  if (!account) return res.status(202).json(message);
  const now = new Date();
  try {
    await PasswordHelp.updateOne({ phone, $or: [{ expiresAt: { $lte: now } }, { handledAt: { $exists: true, $lte: new Date(+now - 60000) } }] },
      { $set: { phone, expiresAt: new Date(+now + 7 * 86400000) }, $unset: { handledAt: '', handledBy: '', customer: '' } }, { upsert: true });
  } catch (error) {
    if (error.code !== 11000) throw error;
  }
  res.status(202).json(message);
}

export async function passwordHelpList(req, res) {
  res.json(await list(PasswordHelp, { expiresAt: { $gt: new Date() }, handledAt: { $exists: false } }, req.query));
}

export async function issueTemporaryPassword(req, res) {
  const key = id(req.params.id);
  const requestedPhone = recoveryPhone(req.body.phone);
  check(req.body.verified === true, 'Hãy xác nhận đã kiểm tra danh tính chủ tài khoản.');
  const temporaryPassword = randomBytes(12).toString('base64url');
  const hash = await bcrypt.hash(temporaryPassword, 12);
  const expiresAt = new Date(Date.now() + 30 * 60000);
  await transaction(async session => {
    const user = await User.findOne({ _id: key, role: 'customer', active: true }).session(session);
    check(user && !user.email.endsWith('@barberhub.invalid'), 'Không tìm thấy tài khoản khách hàng đang hoạt động.', 404);
    const phone = recoveryPhone(user.phone);
    check(phone === requestedPhone, 'Số điện thoại của tài khoản không khớp với yêu cầu.', 409);
    const request = await PasswordHelp.findOneAndUpdate({
      phone, expiresAt: { $gt: new Date() }, handledAt: { $exists: false }
    }, { handledAt: new Date(), handledBy: req.user._id, customer: key }, { session });
    check(request, 'Số điện thoại này chưa có yêu cầu đang chờ hoặc yêu cầu đã được xử lý.', 409);
    user.set({ password: hash, temporaryPasswordExpiresAt: expiresAt, tokenVersion: user.tokenVersion + 1 });
    await user.save({ session });
  });
  res.set('Cache-Control', 'no-store').json({ temporaryPassword, expiresAt });
}

export async function saveCustomer(req, res) {
  const existing = req.params.id
    ? await User.findOne({ _id: id(req.params.id), role: 'customer' })
    : new User({ role: 'customer', password: await bcrypt.hash(randomBytes(36).toString('base64url'), 12) });
  check(existing, 'Không tìm thấy khách hàng.', 404);
  const name = cleanText(req.body.name, 100);
  const mail = req.body.email ? email(req.body.email) : existing.email || `guest-${existing._id}@barberhub.invalid`;
  const mobile = phone(req.body.phone);
  const data = { name, phone: mobile, email: mail, search: fold(`${name} ${mail} ${mobile}`) };
  if (req.user.role === 'admin') {
    if (typeof req.body.active === 'boolean') data.active = req.body.active;
    if (req.body.note !== undefined) data.note = cleanText(req.body.note, 500, false);
  }
  if (!req.params.id && req.body.password) data.password = await bcrypt.hash(password(req.body.password), 12);
  existing.set(data);
  await existing.save();
  res.status(req.params.id ? 200 : 201).json(accountView(existing));
}

export async function adjustPoints(req, res) {
  const points = integer(req.body.points, 0, 100_000_000);
  const user = await User.findOneAndUpdate({ _id: id(req.params.id), role: 'customer' },
    { $set: { points }, $max: { lifetimePoints: points } }, { new: true });
  check(user, 'Không tìm thấy khách hàng.', 404);
  res.json(accountView(user));
}

export async function customerHistory(req, res) {
  const user = req.params.id
    ? await User.findOne({ _id: id(req.params.id), role: 'customer' })
    : req.user;
  check(user, 'Không tìm thấy khách hàng.', 404);
  const filter = { customer: user._id };
  const [appointments, invoices, reviews, shop] = await Promise.all([
    list(Appointment, filter, req.query), list(Invoice, { ...filter, status: 'paid' }, req.query),
    list(Review, filter, req.query), settings()
  ]);
  res.json({
    user: accountView(user), appointments, invoices, reviews,
    tier: tier(user.lifetimePoints, shop), tiers: shop.tiers,
    pointValue: shop.pointValue, earnEvery: shop.earnEvery, cancelHours: shop.cancelHours
  });
}
