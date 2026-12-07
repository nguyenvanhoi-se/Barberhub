import { Appointment, Slot } from '../models/index.js';
import { check, choice, cleanText, id } from '../utils/rules.js';
import { expireBookingHolds, lockSchedule, transaction } from '../services/schedule.js';

const code = key => `BH${String(key).toUpperCase()}`;

export async function checkout(req, res) {
  await expireBookingHolds();
  const appointment = await Appointment.findOne({ _id: id(req.params.id), customer: req.user._id }).populate('barber', 'name');
  check(appointment, 'Không tìm thấy lịch hẹn.', 404);
  const { _id, customerName, services, day, start, end, barber, status, payment, paymentExpiredAt } = appointment;
  res.json({ _id, code: code(_id), customerName, customerEmail: req.user.email, services, day, start, end,
    barber, status, payment, paymentExpiredAt });
}

export async function submitPayment(req, res) {
  await expireBookingHolds();
  const key = id(req.params.id);
  const appointment = await transaction(async session => {
    await lockSchedule(session);
    const record = await Appointment.findOne({ _id: key, customer: req.user._id }).session(session);
    check(record?.payment, 'Không tìm thấy lịch cần thanh toán.', 404);
    if (['review', 'paid'].includes(record.payment.status) && !record.payment.refundedAt) return record;
    check(record.locked && record.status === 'pending' && record.payment.status === 'unpaid'
      && record.payment.expiresAt > new Date(), 'Lịch này đã hủy hoặc hết thời gian giữ chỗ.', 409);
    record.payment.set({ status: 'review', submittedAt: new Date(), note: '' });
    return record.save({ session });
  });
  res.json({ payment: appointment.payment });
}

export async function updatePayment(req, res) {
  const key = id(req.params.id);
  const action = choice(req.body.action, ['confirm', 'reject', 'refund']);
  const note = cleanText(req.body.note ?? '', 350, action !== 'confirm');
  const result = await transaction(async session => {
    await lockSchedule(session);
    const record = await Appointment.findById(key).session(session);
    check(record?.payment, 'Lịch hẹn này không có khoản chuyển khoản.', 404);
    const payment = record.payment;
    const now = new Date();
    if (action === 'confirm') {
      if (payment.status === 'paid' && !payment.refundedAt) return record;
      check(record.status === 'pending' && payment.status === 'review' && record.locked,
        'Lịch hẹn không còn chờ đối soát.', 409);
      payment.set({ status: 'paid', confirmedAt: now, confirmedBy: req.user._id, note: '' });
    } else if (action === 'reject') {
      check(record.status === 'pending' && payment.status === 'review', 'Lịch hẹn không còn chờ đối soát.', 409);
      payment.set({ status: 'unpaid', note, submittedAt: undefined });
      if (payment.expiresAt <= now) {
        await Slot.deleteMany({ appointment: key }, { session });
        record.set({ status: 'cancelled', locked: false, paymentExpiredAt: now });
      }
    } else {
      if (payment.refundedAt) return record;
      check(payment.status === 'paid' && ['pending', 'confirmed', 'arrived', 'no_show'].includes(record.status),
        'Chỉ ghi hoàn tiền cho lịch đã trả tiền và chưa được phục vụ.', 409);
      await Slot.deleteMany({ appointment: key }, { session });
      payment.set({ refundedAt: now, refundedBy: req.user._id, refundReason: note });
      record.set({ status: 'cancelled', locked: false });
    }
    return record.save({ session });
  });
  res.json({ _id: result._id, status: result.status, payment: result.payment });
}
