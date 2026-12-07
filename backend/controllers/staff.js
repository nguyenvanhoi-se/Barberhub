import bcrypt from 'bcrypt';
import { Appointment, Attendance, Invoice, Leave, PayAdjustment, Service, Shift, User, settings } from '../models/index.js';
import { email, password, phone } from './accounts.js';
import { check, choice, cleanText, fold, id, ids, integer, isoDay, list, minutes, monthBounds, search, staffRoles, today, utc } from '../utils/rules.js';
import { lockSchedule, transaction } from '../services/schedule.js';

const staffFilter = { role: { $in: staffRoles } };
const employeeFields = 'name email phone active role bio image skills baseSalary allowance commissionRate';
const activeStates = { $in: ['pending', 'confirmed', 'arrived', 'serving'] };

export async function listStaff(req, res) {
  const filter = { ...staffFilter, ...search(req.query) };
  if (req.query.role) filter.role = choice(req.query.role, staffRoles);
  if (['true', 'false'].includes(req.query.active)) filter.active = req.query.active === 'true';
  res.json(await list(User, filter, req.query, employeeFields));
}

export async function saveStaff(req, res) {
  const body = req.body;
  const key = req.params.id && id(req.params.id);
  const name = cleanText(body.name, 100);
  const mail = email(body.email);
  const mobile = phone(body.phone);
  const role = choice(body.role, staffRoles);
  const hash = body.password || !key ? await bcrypt.hash(password(body.password), 12) : null;
  const skills = role === 'barber' && body.skills?.length ? ids(body.skills, 100) : [];
  const updated = await transaction(async session => {
    await lockSchedule(session);
    const employee = key ? await User.findOne({ _id: key, ...staffFilter }).session(session) : new User();
    check(employee, 'Không tìm thấy nhân viên.', 404);
    const active = typeof body.active === 'boolean' ? body.active : employee.active;
    check(!key || String(req.user._id) !== key || (role === 'admin' && active), 'Bạn không thể tự thu hồi quyền quản trị.');
    if (skills.length) check(await Service.countDocuments({ _id: { $in: skills }, components: { $size: 0 } }).session(session) === skills.length,
      'Chuyên môn phải là dịch vụ đơn hợp lệ.');
    if (key && employee.role === 'barber') {
      const removed = employee.skills.some(skill => !skills.includes(String(skill)));
      if (!active || role !== 'barber' || removed) {
        check(!await Appointment.exists({ barber: key, status: activeStates }).session(session),
          'Hãy xử lý các lịch đang phân công trước khi thay đổi thợ.', 409);
      }
    }
    const invalidate = key && (employee.role !== role || employee.active !== active || hash);
    employee.set({
      name, email: mail, phone: mobile, search: fold(`${name} ${mail} ${mobile}`),
      role, active, skills, bio: cleanText(body.bio ?? '', 800, false),
      baseSalary: integer(body.baseSalary ?? 0), allowance: integer(body.allowance ?? 0),
      commissionRate: integer(body.commissionRate ?? 0, 0, 100),
      ...(hash && { password: hash }), ...(invalidate && { tokenVersion: employee.tokenVersion + 1 })
    });
    return employee.save({ session });
  });
  res.status(key ? 200 : 201).json(await User.findById(updated._id).select(employeeFields));
}

function employeeScope(req) {
  return req.user.role === 'admin'
    ? (req.query.employee ? { employee: id(req.query.employee) } : {})
    : { employee: req.user._id };
}

function period(query) {
  const { start, end } = monthBounds(query.month || today().slice(0, 7));
  return { $gte: start, $lt: end };
}

export async function staffRecordList(req, res) {
  const models = { shifts: Shift, attendance: Attendance, leave: Leave };
  const Model = models[req.params.kind];
  check(Model, 'Không tìm thấy nghiệp vụ nhân sự.', 404);
  const filter = { ...employeeScope(req), day: req.query.day ? isoDay(req.query.day) : period(req.query) };
  if (Model === Leave && req.query.status) filter.status = choice(req.query.status, ['pending', 'approved', 'rejected']);
  const result = await list(Model, filter, req.query);
  await Model.populate(result.items, { path: 'employee', select: 'name role' });
  res.json(result);
}

export async function saveShift(req, res) {
  const key = req.params.id && id(req.params.id);
  const day = isoDay(req.body.day);
  const employeeId = id(req.body.employee);
  const start = minutes(req.body.start);
  const end = minutes(req.body.end);
  check(end > start && start % 5 === 0 && end % 5 === 0, 'Giờ ca phải theo mốc 5 phút và kết thúc sau khi bắt đầu.');
  check(day >= today(), 'Không thể sửa ca trong quá khứ.');
  const saved = await transaction(async session => {
    await lockSchedule(session);
    const employee = await User.findOne({ _id: employeeId, ...staffFilter, active: true }).session(session);
    check(employee, 'Không tìm thấy nhân viên đang hoạt động.', 404);
    const shift = key ? await Shift.findById(key).session(session) : new Shift();
    check(shift, 'Không tìm thấy ca làm.', 404);
    if (key) {
      check(shift.day >= today() && !await Attendance.exists({ shift: key }).session(session), 'Ca đã qua hoặc đã có chấm công.');
      const conflict = await Appointment.exists({
        barber: shift.employee, day: shift.day, locked: true,
        start: { $gte: utc(shift.day, shift.start), $lt: utc(shift.day, shift.end) },
        ...(String(shift.employee) === employeeId && shift.day === day && {
          $or: [{ start: { $lt: utc(day, start) } }, { end: { $gt: utc(day, end) } }]
        })
      }).session(session);
      check(!conflict, 'Ca đang có lịch hẹn nằm ngoài ca mới.', 409);
    }
    const overlap = await Shift.exists({
      employee: employeeId, day, start: { $lt: end }, end: { $gt: start },
      ...(key && { _id: { $ne: key } })
    }).session(session);
    check(!overlap, 'Ca làm bị trùng giờ.', 409);
    return shift.set({ employee: employeeId, day, start, end }).save({ session });
  });
  res.status(key ? 200 : 201).json(saved);
}

export async function deleteShift(req, res) {
  await transaction(async session => {
    await lockSchedule(session);
    const shift = await Shift.findById(id(req.params.id)).session(session);
    check(shift, 'Không tìm thấy ca làm.', 404);
    check(shift.day >= today() && !await Attendance.exists({ shift: shift._id }).session(session), 'Ca đã qua hoặc đã có chấm công.');
    check(!await Appointment.exists({
      barber: shift.employee, day: shift.day, locked: true,
      start: { $gte: utc(shift.day, shift.start), $lt: utc(shift.day, shift.end) }
    }).session(session), 'Ca đang có lịch hẹn.', 409);
    await shift.deleteOne({ session });
  });
  res.sendStatus(204);
}

export async function attendance(req, res) {
  const key = id(req.body.shiftId);
  const action = choice(req.body.action, ['in', 'out']);
  const result = await transaction(async session => {
    await lockSchedule(session);
    const shift = await Shift.findOne({ _id: key, employee: req.user._id, day: today() }).session(session);
    check(shift, 'Bạn chỉ được chấm công cho ca của mình trong hôm nay.', 403);
    const existing = await Attendance.findOne({ shift: key }).session(session);
    if (action === 'in') {
      check(new Date() < utc(shift.day, shift.end), 'Ca làm đã kết thúc.');
      return existing ?? new Attendance({ shift: key, employee: req.user._id, day: shift.day, checkIn: new Date() }).save({ session });
    }
    check(existing?.checkIn, 'Cần chấm công vào ca trước.');
    if (!existing.checkOut) {
      existing.checkOut = new Date();
      await existing.save({ session });
    }
    return existing;
  });
  res.json(result);
}

export async function requestLeave(req, res) {
  const day = isoDay(req.body.day);
  check(day >= today(), 'Không thể xin nghỉ cho ngày đã qua.');
  const employee = req.user.role === 'admin' && req.body.employee ? id(req.body.employee) : req.user._id;
  check(await User.exists({ _id: employee, ...staffFilter, active: true }), 'Không tìm thấy nhân viên.', 404);
  res.status(201).json(await Leave.create({ employee, day, reason: cleanText(req.body.reason, 300) }));
}

export async function decideLeave(req, res) {
  const key = id(req.params.id);
  const status = choice(req.body.status, ['approved', 'rejected']);
  const result = await transaction(async session => {
    await lockSchedule(session);
    const leave = await Leave.findById(key).session(session);
    check(leave?.status === 'pending', 'Đơn nghỉ đã được xử lý hoặc không tồn tại.', 409);
    if (status === 'approved') {
      check(leave.day >= today(), 'Ngày nghỉ đã qua.');
      check(!await Appointment.exists({ barber: leave.employee, day: leave.day, status: activeStates }).session(session),
        'Nhân viên đang có lịch hẹn trong ngày xin nghỉ.', 409);
    }
    return leave.set({ status }).save({ session });
  });
  res.json(result);
}

export async function salaries(req, res) {
  const month = req.query.month || today().slice(0, 7);
  const { start, end } = monthBounds(month);
  const scope = employeeScope(req);
  const result = await list(User, { ...staffFilter, ...(scope.employee && { _id: scope.employee }), ...search(req.query) },
    req.query, 'name role baseSalary allowance active');
  const keys = result.items.map(item => item._id);
  const [adjustments, commissions, attendanceCounts, shifts] = await Promise.all([
    PayAdjustment.find({ employee: { $in: keys }, month }).lean(),
    Invoice.aggregate([
      { $match: { barber: { $in: keys }, status: 'paid', paidAt: { $gte: utc(start), $lt: utc(end) } } },
      { $group: { _id: '$barber', total: { $sum: '$commission' } } }
    ]),
    Attendance.aggregate([
      { $match: { employee: { $in: keys }, day: { $gte: start, $lt: end }, checkOut: { $type: 'date' } } },
      { $group: { _id: '$employee', total: { $sum: 1 }, minutes: { $sum: { $divide: [{ $subtract: ['$checkOut', '$checkIn'] }, 60000] } } } }
    ]),
    Shift.aggregate([
      { $match: { employee: { $in: keys }, day: { $gte: start, $lt: end } } },
      { $group: { _id: '$employee', total: { $sum: 1 } } }
    ])
  ]);
  const matching = (rows, employee, key = '_id') => rows.find(row => String(row[key]) === String(employee));
  result.items = result.items.map(item => {
    const adjustment = matching(adjustments, item._id, 'employee');
    const commission = matching(commissions, item._id)?.total ?? 0;
    const attendance = matching(attendanceCounts, item._id);
    const bonus = adjustment?.bonus ?? 0;
    const additionalAllowance = adjustment?.allowance ?? 0;
    const total = item.baseSalary + item.allowance + bonus + additionalAllowance + commission;
    return {
      ...item, month, attendance: attendance?.total ?? 0, hours: Math.round((attendance?.minutes ?? 0) / 6) / 10,
      shifts: matching(shifts, item._id)?.total ?? 0, commission, bonus, additionalAllowance, total, note: adjustment?.note ?? ''
    };
  });
  res.json(result);
}

export async function saveAdjustment(req, res) {
  const employee = id(req.body.employee);
  monthBounds(req.body.month);
  check(await User.exists({ _id: employee, ...staffFilter }), 'Không tìm thấy nhân viên.', 404);
  res.json(await PayAdjustment.findOneAndUpdate({ employee, month: req.body.month }, {
    bonus: integer(req.body.bonus ?? 0), allowance: integer(req.body.allowance ?? 0),
    note: cleanText(req.body.note ?? '', 300, false)
  }, { new: true, upsert: true }));
}
