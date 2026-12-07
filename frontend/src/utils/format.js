const tz = 'Asia/Ho_Chi_Minh';
const dateFormat = new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: tz });
const timeFormat = new Intl.DateTimeFormat('vi-VN', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: tz });
const dayFormat = new Intl.DateTimeFormat('sv-SE', { timeZone: tz });
const currency = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' });
export const fold = value => value.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd');
export const money = value => currency.format(value ?? 0);
export const today = () => dayFormat.format();
export const monthNow = () => today().slice(0, 7);
export const date = value => value ? dateFormat.format(new Date(value.length === 10 ? `${value}T00:00:00+07:00` : value)) : '—';
export const time = value => value ? timeFormat.format(new Date(value)) : '—';
export const hour = value => `${String(Math.floor(value / 60)).padStart(2, '0')}:${String(value % 60).padStart(2, '0')}`;
export const localDay = value => value ? dayFormat.format(new Date(value)) : '';
export const roles = { customer: 'Khách hàng', admin: 'Quản trị viên', receptionist: 'Lễ tân', barber: 'Thợ cắt tóc' };
export const states = {
  pending: 'Chờ xác nhận', confirmed: 'Đã xác nhận', arrived: 'Khách đã đến', serving: 'Đang phục vụ',
  completed: 'Hoàn thành', cancelled: 'Đã hủy', no_show: 'Không đến', unpaid: 'Chờ thanh toán',
  paid: 'Đã thanh toán', void: 'Đã hủy', approved: 'Đã duyệt', rejected: 'Từ chối'
};
export const movementKinds = { receipt: 'Nhập kho', issue: 'Xuất kho', count: 'Kiểm kê', sale: 'Bán hàng' };
export const weekdays = ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy'];
export const options = object => Object.entries(object).map(([value, label]) => ({ value, label }));
export const toOptions = rows => rows.map(row => ({ value: row._id, label: row.name }));
