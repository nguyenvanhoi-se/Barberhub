import mongoose from 'mongoose';
import { Appointment, Invoice, Leave, Service, Settings, Shift, Slot, User, settings } from '../models/index.js';
import { AppError, addDays, check, cleanText, fold, id, ids, isoDay, minutes, settledStates, timeLabel, today, utc } from '../utils/rules.js';

const transitions = {
  pending: ['confirmed', 'cancelled'], confirmed: ['arrived', 'cancelled', 'no_show'],
  arrived: ['serving', 'cancelled'], serving: ['completed']
};
export const transaction = work => mongoose.connection.transaction(work);
const withSession = (query, session) => query.session(session ?? null);

export async function lockSchedule(session) {
  return Settings.findOneAndUpdate({ key: 'shop' }, { $inc: { __v: 1 } }, { new: true, session });
}

const expiredHolds = now => ({ locked: true, 'payment.status': 'unpaid', 'payment.expiresAt': { $lte: now } });
async function releaseExpired(now, session) {
  const records = await Appointment.find(expiredHolds(now)).select('_id').session(session);
  if (!records.length) return;
  const keys = records.map(item => item._id);
  await Slot.deleteMany({ appointment: { $in: keys } }, { session });
  await Appointment.updateMany({ _id: { $in: keys } }, {
    $set: { locked: false, status: 'cancelled', paymentExpiredAt: now }
  }, { session });
}

export async function expireBookingHolds() {
  const now = new Date();
  if (!await Appointment.exists(expiredHolds(now))) return;
  await transaction(async session => {
    await lockSchedule(session);
    await releaseExpired(now, session);
  });
}

export function onlineBank(shop) {
  if (!shop.bookingQr?.url || !shop.bankName || !shop.bankAccount || !shop.accountName) return null;
  return { qr: shop.bookingQr.toObject(), bankName: shop.bankName, bankAccount: shop.bankAccount, accountName: shop.accountName };
}

export function opening(shop, day) {
  if (shop.holidays.includes(day)) return null;
  const weekday = new Date(`${day}T00:00:00Z`).getUTCDay();
  const hours = shop.hours.find(item => item.weekday === weekday);
  return hours ? [minutes(hours.open), minutes(hours.close)] : null;
}

export async function selectedServices(value, session) {
  const requested = ids(value);
  const found = await withSession(Service.find({ _id: { $in: requested }, active: true }).populate('category', 'active'), session);
  check(found.length === requested.length && found.every(item => item.category?.active), 'Có dịch vụ đã ngừng cung cấp.');
  const leaves = [...new Set(found.flatMap(item => item.components.map(String)))];
  if (leaves.length) {
    const components = await withSession(Service.find({ _id: { $in: leaves }, active: true }).populate('category', 'active'), session);
    check(components.length === leaves.length && components.every(item => item.category?.active && !item.components.length),
      'Có dịch vụ trong combo đã ngừng cung cấp.');
  }
  return {
    skills: [...new Set(found.flatMap(item => item.components.length ? item.components.map(String) : [String(item._id)]))],
    duration: found.reduce((sum, item) => sum + item.duration, 0),
    items: requested.map(key => {
      const item = found.find(service => String(service._id) === key);
      return { service: item._id, name: item.name, duration: item.duration, price: item.price };
    })
  };
}

export async function eligibleBarbers(skills, barber, session) {
  const filter = { role: 'barber', active: true, skills: { $all: skills } };
  if (barber) filter._id = id(barber);
  return withSession(User.find(filter).select('name skills').sort({ name: 1, _id: 1 }), session);
}

function slotTimes(start, end) {
  const result = [];
  for (let at = +start; at < +end; at += 300000) result.push(new Date(at));
  return result;
}

export function bookingDay(day) {
  isoDay(day);
  check(day >= today() && day <= addDays(today(), 60), 'Bạn có thể chọn lịch trong 60 ngày tới.');
  return day;
}

async function scheduleOptions({ day, serviceIds, barberId }, session, except, preselected) {
  bookingDay(day);
  const shop = await settings(session);
  const services = preselected ?? await selectedServices(serviceIds, session);
  const hours = opening(shop, day);
  if (!hours) return { slots: [], available: [] };
  const barbers = await eligibleBarbers(services.skills, barberId, session);
  const filter = { employee: { $in: barbers.map(person => person._id) }, day };
  const shifts = await withSession(Shift.find(filter), session);
  const leaves = await withSession(Leave.find({ ...filter, status: 'approved' }), session);
  const reservations = await withSession(Slot.find({
    barber: filter.employee, at: { $gte: utc(day), $lt: utc(addDays(day, 1)) },
    ...(except && { appointment: { $ne: except } })
  }), session);
  const occupied = new Set(reservations.map(slot => `${slot.barber}/${+slot.at}`));
  const absent = new Set(leaves.map(item => String(item.employee)));
  const available = [];
  const inShift = new Set();
  const now = new Date();
  for (const barber of barbers) {
    const key = String(barber._id);
    if (absent.has(key)) continue;
    for (const shift of shifts.filter(item => String(item.employee) === key)) {
      const start = Math.ceil(Math.max(shift.start, hours[0]) / 5) * 5;
      const end = Math.min(shift.end, hours[1]);
      for (let time = start; time + services.duration <= end; time += 5) {
        const startAt = utc(day, time);
        inShift.add(time);
        if (startAt <= now || slotTimes(startAt, utc(day, time + services.duration)).some(at => occupied.has(`${key}/${+at}`))) continue;
        available.push({ time: timeLabel(time), barberId: key });
      }
    }
  }
  const free = new Set(available.map(item => item.time));
  const slots = [];
  for (let time = Math.ceil(hours[0] / 5) * 5; time < hours[1]; time += 5) {
    const label = timeLabel(time);
    const status = utc(day, time) <= now ? 'past' : free.has(label) ? 'available' : inShift.has(time) ? 'full' : 'outside';
    slots.push({ time: label, status });
  }
  return { slots, available };
}

export async function bookingAvailability(actor, body) {
  await expireBookingHolds();
  const key = body.appointmentId && id(body.appointmentId);
  let selection;
  if (key) {
    const [appointment, shop] = await Promise.all([Appointment.findById(key), settings()]);
    check(appointment && canChange(actor, appointment, shop), 'Bạn không có quyền đổi lịch này.', 403);
    if (['review', 'paid'].includes(appointment.payment?.status)) {
      const original = appointment.services.map(item => String(item.service));
      const details = await selectedServices(original);
      selection = { ...details, duration: appointment.services.reduce((sum, item) => sum + item.duration, 0) };
    }
  }
  const { slots } = await scheduleOptions(body, undefined, key, selection);
  return { slots };
}

async function keepSlots(appointment, session) {
  await Slot.insertMany(slotTimes(appointment.start, appointment.end).map(at => ({
    at, barber: appointment.barber, appointment: appointment._id
  })), { session });
  appointment.locked = true;
}

const isDesk = actor => ['admin', 'receptionist'].includes(actor.role);

export function canChange(actor, appointment, shop, now = new Date()) {
  if (isDesk(actor)) return ['pending', 'confirmed', 'arrived'].includes(appointment.status);
  return actor.role === 'customer' && String(appointment.customer?._id ?? appointment.customer) === String(actor._id)
    && ['pending', 'confirmed'].includes(appointment.status) && +appointment.start - +now >= shop.cancelHours * 3600000
    && +appointment.start > +now;
}

export async function writeBooking(actor, body, appointmentId) {
  return transaction(async session => {
    const shop = await lockSchedule(session);
    const now = new Date();
    await releaseExpired(now, session);
    const requestId = !appointmentId && actor.role === 'customer' && body.requestId !== undefined
      ? cleanText(body.requestId, 80) : undefined;
    if (requestId) {
      const existing = await Appointment.findOne({ customer: actor._id, requestId }).session(session);
      if (existing) return existing;
    }
    const appointment = appointmentId
      ? await Appointment.findById(id(appointmentId)).session(session)
      : new Appointment({ source: 'online' });
    check(appointment, 'Không tìm thấy lịch hẹn.', 404);
    if (appointmentId) {
      check(canChange(actor, appointment, shop), 'Lịch này đã qua thời hạn đổi hoặc bạn không có quyền đổi.', 403);
      check(appointment.source === 'online', 'Khách trực tiếp được xử lý qua hàng đợi.');
    }
    const serviceIds = body.serviceIds ?? appointment.services.map(item => String(item.service));
    const selected = await selectedServices(serviceIds, session);
    let lines = selected.items;
    if (appointmentId && ['review', 'paid'].includes(appointment.payment?.status)) {
      const oldIds = new Set(appointment.services.map(item => String(item.service)));
      check(oldIds.size === serviceIds.length && serviceIds.every(key => oldIds.has(String(key))),
        'Lịch đang đối soát hoặc đã thanh toán chỉ có thể đổi ngày, giờ và thợ.', 409);
      lines = appointment.services.map(line => line.toObject());
    }
    const duration = lines.reduce((sum, line) => sum + line.duration, 0);
    const day = bookingDay(body.day);
    const time = minutes(body.time);
    const { available } = await scheduleOptions({ day, serviceIds, barberId: body.barberId }, session, appointmentId, { ...selected, duration });
    const chosen = available.find(item => item.time === body.time);
    check(chosen, 'Giờ đã kín hoặc nằm ngoài ca làm việc. Vui lòng chọn lại.', 409);
    const startsAt = utc(day, time);
    const amount = lines.reduce((sum, line) => sum + line.price, 0);
    if (!appointmentId) {
      const customer = actor.role === 'customer' ? actor : await User.findOne({
        _id: id(body.customerId), role: 'customer', active: true
      }).session(session);
      check(customer, 'Không tìm thấy khách hàng đang hoạt động.', 404);
      appointment.customer = customer._id;
      appointment.customerName = customer.name;
      appointment.search = fold(customer.name);
      appointment.requestId = requestId;
      const bank = actor.role === 'customer' && amount > 0 && onlineBank(shop);
      if (bank) appointment.payment = { ...bank, status: 'unpaid', amount, expiresAt: new Date(Math.min(+startsAt, +now + 15 * 60000)) };
    }
    if (appointmentId) {
      if (appointment.payment?.status === 'unpaid') {
        appointment.payment.amount = amount;
        appointment.payment.expiresAt = new Date(Math.min(+startsAt, +appointment.payment.expiresAt));
        if (!amount) appointment.payment = undefined;
      }
      await Slot.deleteMany({ appointment: appointment._id }, { session });
      appointment.status = isDesk(actor) && (!appointment.payment || appointment.payment.status === 'paid') ? 'confirmed' : 'pending';
      appointment.arrivedAt = undefined;
    }
    appointment.set({
      barber: chosen.barberId, services: lines, day, start: startsAt,
      end: utc(day, time + duration),
      note: body.note === undefined ? appointment.note : cleanText(body.note, 500, false)
    });
    await keepSlots(appointment, session);
    return appointment.save({ session });
  }).catch(error => {
    if (error.code === 11000) throw new AppError(409, 'Khung giờ này vừa có người đặt.');
    throw error;
  });
}

export async function walkIn(body) {
  return transaction(async session => {
    await lockSchedule(session);
    const selected = await selectedServices(body.serviceIds, session);
    const customer = body.customerId
      ? await User.findOne({ _id: id(body.customerId), role: 'customer', active: true }).session(session)
      : null;
    check(!body.customerId || customer, 'Không tìm thấy khách hàng đang hoạt động.', 404);
    const [barber] = body.barberId ? await eligibleBarbers(selected.skills, body.barberId, session) : [];
    check(!body.barberId || barber, 'Thợ này chưa có chuyên môn phù hợp.');
    const customerName = customer?.name ?? cleanText(body.customerName, 100);
    const appointment = new Appointment({
      source: 'walkin', customer: customer?._id, customerName, search: fold(customerName),
      barber: barber?._id, services: selected.items, day: today(), arrivedAt: new Date(),
      note: cleanText(body.note ?? '', 500, false), status: 'arrived'
    });
    return appointment.save({ session });
  });
}

export async function assignBarber(appointmentId, body) {
  return transaction(async session => {
    await lockSchedule(session);
    const appointment = await Appointment.findById(id(appointmentId)).session(session);
    check(appointment?.source === 'walkin' && appointment.status === 'arrived', 'Chỉ phân công khách trực tiếp trong hàng đợi.');
    const services = await selectedServices(appointment.services.map(item => String(item.service)), session);
    const [barber] = await eligibleBarbers(services.skills, id(body.barberId), session);
    check(barber, 'Thợ này chưa có chuyên môn phù hợp.');
    appointment.barber = barber._id;
    return appointment.save({ session });
  });
}

export async function addServices(appointmentId, body) {
  return transaction(async session => {
    await lockSchedule(session);
    const appointment = await Appointment.findById(id(appointmentId)).session(session);
    check(appointment && ['arrived', 'serving', 'completed'].includes(appointment.status), 'Lịch này chưa thể thêm dịch vụ phát sinh.');
    check(!await Invoice.exists({ appointment: appointment._id, status: { $ne: 'void' } }).session(session),
      'Lịch này đã được lập hóa đơn.', 409);
    const currentIds = appointment.services.map(item => String(item.service));
    const newIds = ids(body.serviceIds);
    check(!newIds.some(key => currentIds.includes(key)), 'Dịch vụ đã có trong lịch.');
    const selected = await selectedServices(newIds, session);
    if (appointment.barber) check((await eligibleBarbers(selected.skills, String(appointment.barber), session)).length, 'Thợ này chưa có chuyên môn phù hợp.');
    if (appointment.locked) {
      const end = new Date(+appointment.end + selected.duration * 60000);
      const shift = await Shift.exists({
        employee: appointment.barber, day: appointment.day,
        start: { $lte: Math.floor((+appointment.start - +utc(appointment.day)) / 60000) },
        end: { $gte: (+end - +utc(appointment.day)) / 60000 }
      }).session(session);
      const hours = opening(await settings(session), appointment.day);
      check(shift && hours && +end <= +utc(appointment.day, hours[1]), 'Dịch vụ phát sinh vượt giờ làm.');
      await Slot.insertMany(slotTimes(appointment.end, end).map(at => ({
        at, barber: appointment.barber, appointment: appointment._id
      })), { session });
      appointment.end = end;
    }
    appointment.services.push(...selected.items);
    return appointment.save({ session });
  }).catch(error => {
    if (error.code === 11000) throw new AppError(409, 'Dịch vụ phát sinh trùng với lịch tiếp theo của thợ.');
    throw error;
  });
}

export async function changeState(actor, appointmentId, state) {
  return transaction(async session => {
    await lockSchedule(session);
    await releaseExpired(new Date(), session);
    const appointment = await Appointment.findById(id(appointmentId)).session(session);
    check(appointment, 'Không tìm thấy lịch hẹn.', 404);
    const shop = await settings(session);
    const ownerBarber = actor.role === 'barber' && String(actor._id) === String(appointment.barber);
    const allowed = isDesk(actor) || (ownerBarber && ['serving', 'completed'].includes(state))
      || (state === 'cancelled' && canChange(actor, appointment, shop) && actor.role === 'customer');
    check(allowed, 'Bạn không có quyền cập nhật lịch này hoặc lịch đã qua hạn hủy.', 403);
    check(transitions[appointment.status]?.includes(state), 'Trạng thái mới không phù hợp với tiến độ hiện tại.', 409);
    if (state === 'confirmed' && appointment.payment) {
      check(appointment.payment.status === 'paid', 'Cần đối soát khoản chuyển khoản trước khi xác nhận lịch.', 409);
    }
    if (state === 'cancelled' && appointment.payment) {
      check(appointment.payment.status === 'unpaid',
        'Lịch này đang đối soát hoặc đã thanh toán. Quản trị viên cần xử lý khoản chuyển khoản trước.', 409);
    }
    const now = new Date();
    if (state === 'no_show') check(appointment.start <= now, 'Chưa đến giờ hẹn.');
    if (state === 'arrived') {
      check(appointment.day === today(), 'Chỉ tiếp nhận vào ngày đã hẹn.');
      appointment.arrivedAt = now;
    }
    if (state === 'serving') {
      check(appointment.barber && appointment.day === today(), 'Cần phân công thợ và bắt đầu đúng ngày phục vụ.');
      const busy = await Appointment.exists({ barber: appointment.barber, status: 'serving' }).session(session);
      check(!busy, 'Thợ đang phục vụ khách khác.', 409);
      const duration = appointment.services.reduce((sum, item) => sum + item.duration, 0);
      const day = today();
      const start = Math.floor((+now - +utc(day)) / 300000) * 5;
      const end = start + duration;
      const hours = opening(shop, day);
      const shift = await Shift.exists({
        employee: appointment.barber, day, start: { $lte: start }, end: { $gte: end }
      }).session(session);
      const leave = await Leave.exists({ employee: appointment.barber, day, status: 'approved' }).session(session);
      check(hours && start >= hours[0] && end <= hours[1] && shift && !leave, 'Thời lượng phục vụ không còn đủ trong ca làm.');
      await Slot.deleteMany({ appointment: appointment._id }, { session });
      appointment.start = utc(day, start);
      appointment.end = utc(day, end);
      await keepSlots(appointment, session);
      appointment.serviceStartedAt = now;
    }
    if (state === 'completed') appointment.completedAt = now;
    if (settledStates.includes(state)) {
      await Slot.deleteMany({ appointment: appointment._id }, { session });
      appointment.locked = false;
    }
    appointment.status = state;
    return appointment.save({ session });
  }).catch(error => {
    if (error.code === 11000) throw new AppError(409, 'Khoảng phục vụ trùng lịch đã giữ cho khách khác.');
    throw error;
  });
}
