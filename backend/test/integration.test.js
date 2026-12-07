import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import test from 'node:test';
import mongoose from 'mongoose';
import { createApp } from '../app.js';
import { connectDatabase } from '../config/database.js';
import { Appointment, Invoice, Movement, PasswordHelp, Product, Promotion, Service, Settings, Shift, Slot, User } from '../models/index.js';
import { addDays, today, utc } from '../utils/rules.js';

const testUri = process.env.MONGODB_TEST_URI;
test('API với MongoDB replica set: bốn vai trò và luồng nghiệp vụ', { skip: !testUri, timeout: 120000 }, async t => {
  const database = `barberhub_test_${randomBytes(7).toString('hex')}`;
  const uri = new URL(testUri);
  uri.pathname = `/${database}`;
  const demoPassword = randomBytes(18).toString('hex');
  process.env.JWT_SECRET = randomBytes(32).toString('hex');
  const env = { ...process.env, MONGODB_URI: uri.href, DEMO_PASSWORD: demoPassword, NODE_ENV: 'development' };
  const seed = () => {
    const result = spawnSync(process.execPath, ['seeders/demo.js'], { env, encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
  };
  t.after(async () => {
    if (mongoose.connection.name === database) await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });
  await connectDatabase(uri.href);
  seed();
  seed();
  assert.equal(await Invoice.countDocuments(), 8);
  assert.equal((await User.findOne({ email: 'customer@barberhub.example' })).points, 96);
  const server = createApp().listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise(resolve => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}/api`;

  async function request(path, { method = 'GET', body, token, status = 200, origin } = {}) {
    const response = await fetch(base + path, {
      method, headers: { ...(token && { Authorization: `Bearer ${token}` }),
        ...(body !== undefined && { 'Content-Type': 'application/json' }), ...(origin && { Origin: origin }) },
      body: body === undefined ? undefined : JSON.stringify(body)
    });
    const data = response.status === 204 ? null : await response.json();
    if (status !== null) assert.equal(response.status, status, `${method} ${path}: ${JSON.stringify(data)}`);
    return { status: response.status, data };
  }

  let admin, desk, barber, customer, other;
  await t.test('Health, đăng ký, đăng nhập, CORS và giới hạn quyền theo vai trò', async () => {
    await request('/health');
    await request('/public/catalog', { origin: 'https://khong-duoc-phep.example', status: 403 });
    [admin, desk, barber, customer] = await Promise.all(['admin', 'desk', 'barber1', 'customer'].map(async name => {
      const result = await request('/auth/login', { method: 'POST', body: { email: `${name}@barberhub.example`, password: demoPassword } });
      return result.data;
    }));
    const response = await request('/auth/register', { method: 'POST', status: 201,
      body: { name: 'Khách thử nghiệm', email: 'new@example.test', password: demoPassword, role: 'admin' } });
    other = response.data;
    assert.equal(other.user.role, 'customer');
    await request('/reports', { token: admin.token });
    await request('/reports', { token: desk.token, status: 403 });
    await request('/reports', { token: barber.token, status: 403 });
    await request('/staff', { token: customer.token, status: 403 });
    await request('/personnel/payroll', { token: customer.token, status: 403 });
    await request('/catalog/products', { token: desk.token });
    await request('/catalog/suppliers', { token: desk.token, status: 403 });
    const people = await request('/customers?q=anh%20nam', { token: desk.token });
    assert.equal(people.data.items[0].name, 'Anh Nam');
    assert.equal(Object.hasOwn(people.data.items[0], 'password'), false);
  });

  const tomorrow = addDays(today(), 1);
  const service = await Service.findOne({ name: 'Cắt tóc nam' });
  const beard = await Service.findOne({ name: 'Tỉa râu' });
  let record;
  await t.test('Đặt trùng đồng thời, ngoài giờ/ca, đổi lịch, phân quyền sở hữu và hủy', async () => {
    const body = { serviceIds: [String(service._id)], barberId: barber.user._id, day: tomorrow, time: '11:00' };
    const requests = await Promise.all([customer, other].map(person => request('/appointments', { method: 'POST', body, token: person.token, status: null })));
    assert.deepEqual(requests.map(result => result.status).sort(), [201, 409]);
    const index = requests.findIndex(result => result.status === 201);
    const owner = [customer, other][index];
    const stranger = [customer, other][1 - index];
    record = requests[index].data;
    assert.equal(await Slot.countDocuments({ appointment: record._id }), 6);
    await request('/appointments', { method: 'POST', token: owner.token, status: 409, body: { ...body, time: '08:45' } });
    const noShift = addDays(today(), 40);
    await request('/appointments', { method: 'POST', token: owner.token, status: 409, body: { ...body, day: noShift } });
    await request('/appointments', { method: 'POST', token: owner.token, status: 400, body: { ...body, day: addDays(today(), -1) } });
    const path = `/appointments/${record._id}`;
    await request(path + '/schedule', { method: 'PATCH', token: stranger.token, status: 403, body: { ...body, time: '11:30' } });
    await request(path + '/schedule', { method: 'PATCH', token: owner.token, body: { ...body, time: '11:30' } });
    assert.equal(await Slot.countDocuments({ appointment: record._id, at: { $lt: utc(tomorrow, 690) } }), 0);
    await request(path + '/state', { method: 'PATCH', token: barber.token, status: 403, body: { status: 'confirmed' } });
    await request(path + '/state', { method: 'PATCH', token: desk.token, body: { status: 'confirmed' } });
    await request(path + '/state', { method: 'PATCH', token: owner.token, body: { status: 'cancelled' } });
    assert.equal(await Slot.countDocuments({ appointment: record._id }), 0);
  });

  await t.test('Khách trực tiếp, thợ phục vụ, chấm công và đánh giá có quyền sở hữu', async context => {
    context.mock.timers.enable({ apis: ['Date'], now: +utc(today(), 675) });
    const response = await request('/appointments/walk-ins', { method: 'POST', token: desk.token, status: 201,
      body: { customerId: customer.user._id, serviceIds: [String(service._id)] } });
    const id = response.data._id;
    const queue = await request('/appointments?queue=true', { token: desk.token });
    assert.ok(queue.data.items.some(item => item._id === id));
    await request(`/appointments/${id}/barber`, { method: 'PATCH', token: desk.token, body: { barberId: barber.user._id } });
    await request(`/appointments/${id}/state`, { method: 'PATCH', token: barber.token, body: { status: 'serving' } });
    await request(`/appointments/${id}/services`, { method: 'POST', token: desk.token, body: { serviceIds: [String(beard._id)] } });
    await request(`/appointments/${id}/state`, { method: 'PATCH', token: barber.token, body: { status: 'completed' } });
    assert.equal((await Appointment.findById(id)).services.length, 2);
    await request('/reviews', { method: 'POST', token: other.token, status: 403, body: { appointmentId: id, serviceRating: 4, barberRating: 4 } });
    await request('/reviews', { method: 'POST', token: customer.token, status: 201, body: { appointmentId: id, serviceRating: 5, barberRating: 5 } });
    await request('/reviews', { method: 'POST', token: customer.token, status: 409, body: { appointmentId: id, serviceRating: 5, barberRating: 5 } });
    const shift = await Shift.findOne({ employee: barber.user._id, day: today() });
    for (const action of ['in', 'out']) await request('/personnel/attendance', { method: 'POST', token: barber.token, body: { shiftId: String(shift._id), action } });
    record = { _id: id };
  });

  await t.test('Hóa đơn, thanh toán đồng thời, kho, điểm, hoa hồng và báo cáo', async () => {
    const product = await Product.findOne({ sku: 'DEMO-WAX' });
    const before = (await User.findById(customer.user._id)).points;
    const body = { appointmentId: record._id, products: [{ id: String(product._id), quantity: 2 }], points: 3,
      promoCode: 'BARBERDEMO', tip: 20000, requestId: 'test-billing', total: 2 };
    const quote = await request('/invoices/preview', { method: 'POST', token: desk.token, body });
    assert.equal(quote.data.total, 487000);
    const [issue, retry] = await Promise.all([1, 2].map(() =>
      request('/invoices', { method: 'POST', status: 201, token: desk.token, body })));
    assert.equal(issue.data._id, retry.data._id);
    const url = `/invoices/${issue.data._id}`;
    await request(url, { token: customer.token, status: 404 });
    const payments = await Promise.all([1, 2, 3].map(() => request(url + '/pay', {
      method: 'POST', token: desk.token, body: { method: 'transfer' }
    })));
    assert.ok(payments.every(result => result.data.status === 'paid'));
    await request(url, { token: customer.token });
    await request(url, { token: other.token, status: 404 });
    await request(url + '/void', { method: 'POST', token: desk.token, status: 409, body: { reason: 'Thử hủy hóa đơn đã trả' } });
    assert.equal((await Product.findById(product._id)).stock, product.stock - 2);
    assert.equal(await Movement.countDocuments({ invoice: issue.data._id }), 1);
    assert.equal((await Promotion.findOne({ code: body.promoCode })).used, 1);
    assert.equal((await User.findById(customer.user._id)).points, before - 3 + 46);
    const report = await request('/reports', { token: admin.token });
    assert.equal(report.data.revenue, 960000 + 467000);
    assert.ok(report.data.byBarber.some(row => row.id === barber.user._id && row.commission > 0));
    await request('/stock/movements', { method: 'POST', token: admin.token, status: 409,
      body: { kind: 'issue', productId: String(product._id), quantity: 10000 } });
    const movements = await Promise.all([1, 2].map(() => request('/stock/movements', { method: 'POST', token: admin.token, status: 201,
      body: { requestId: 'issue-once', kind: 'issue', productId: String(product._id), quantity: 1 } })));
    assert.equal(movements[0].data._id, movements[1].data._id);
    assert.equal((await Product.findById(product._id)).stock, product.stock - 3);
    const payroll = await request('/personnel/payroll', { token: barber.token });
    assert.equal(payroll.data.items.length, 1);
    assert.ok(payroll.data.items[0].commission > 0);
  });

  await t.test('Danh mục, dòng tiền và đổi mật khẩu', async () => {
    const item = await request('/catalog/categories', { method: 'POST', token: admin.token, status: 201, body: { name: 'Đồ dùng thử' } });
    await request(`/catalog/categories/${item.data._id}`, { method: 'PATCH', token: admin.token, body: { name: 'Đồ dùng thử', active: false } });
    const filtered = await request('/catalog/categories?q=do%20dung&active=false', { token: admin.token });
    assert.equal(filtered.data.total, 1);
    const [cash, repeatedCash] = await Promise.all([1, 2].map(() => request('/cash', { method: 'POST', token: admin.token, status: 201,
      body: { requestId: 'cash-once', day: today(), kind: 'expense', category: 'Vệ sinh', amount: 100000 } })));
    assert.equal(cash.data._id, repeatedCash.data._id);
    await request(`/cash/${cash.data._id}/void`, { method: 'POST', token: admin.token });
    const changed = await request('/auth/password', { method: 'PATCH', token: other.token,
      body: { current: demoPassword, password: randomBytes(16).toString('hex') } });
    await request('/auth/me', { token: other.token, status: 401 });
    await request('/auth/me', { token: changed.data.token });
    await request('/auth/logout', { method: 'POST', token: changed.data.token, status: 204 });
    await request('/auth/me', { token: changed.data.token, status: 401 });
  });

  await t.test('Ảnh: phân quyền, kiểm tra nội dung tệp và giới hạn dung lượng', async () => {
    const path = `/images/services/${service._id}`;
    async function imageRequest(token, file) {
      const form = new FormData();
      form.append('image', new Blob([file], { type: 'image/png' }), 'test.png');
      return fetch(base + path, { method: 'POST', body: form, headers: { Authorization: `Bearer ${token}` } });
    }
    assert.equal((await imageRequest(desk.token, 'not an image')).status, 403);
    const invalid = await imageRequest(admin.token, 'not an image');
    assert.equal(invalid.status, 415);
    assert.match((await invalid.json()).message, /JPEG, PNG hoặc WebP/);
    const large = await imageRequest(admin.token, Buffer.alloc(5 * 1024 * 1024 + 1));
    assert.equal(large.status, 413);
  });


  await t.test('Hỗ trợ mật khẩu bằng số điện thoại, phân quyền và bắt buộc đổi mật khẩu tạm', async () => {
    const email = customer.user.email;
    const phone = '0912345678';
    await request('/auth/me', { method: 'PATCH', token: customer.token, body: { name: customer.user.name, phone: '+84 912 345 678' } });
    const send = phone => request('/auth/password-help', { method: 'POST', body: { phone }, status: 202 });
    const known = await send(phone);
    const unknown = await send('0912345679');
    await send('+84 912 345 678');
    assert.deepEqual(known.data, unknown.data);
    assert.equal(await PasswordHelp.countDocuments({ phone }), 1);
    assert.equal(await PasswordHelp.countDocuments({ phone: '0912345679' }), 0);
    await request('/auth/password-help', { method: 'POST', body: { phone: '123' }, status: 400 });
    await request('/customers/password-help', { token: desk.token, status: 403 });
    const pending = await request('/customers/password-help', { token: admin.token });
    assert.ok(pending.data.items.some(entry => entry.phone === phone));
    const matches = await request('/customers?phone=' + phone, { token: admin.token });
    assert.equal(matches.data.items[0]._id, customer.user._id);
    const path = '/customers/' + customer.user._id + '/temporary-password';
    const issue = (token, body, status = 200) => request(path, { method: 'POST', token, body, status });
    await issue(undefined, { phone, verified: true }, 401);
    await issue(desk.token, { phone, verified: true }, 403);
    await issue(admin.token, { phone, verified: false }, 400);
    await issue(admin.token, { phone: '0912345679', verified: true }, 409);
    const { data: result } = await issue(admin.token, { phone, verified: true });
    await issue(admin.token, { phone, verified: true }, 409);
    await request('/auth/me', { token: customer.token, status: 401 });
    const login = (password, status = 200) => request('/auth/login', { method: 'POST', body: { email, password }, status });
    await login(demoPassword, 401);
    const temporary = (await login(result.temporaryPassword)).data;
    assert.equal(temporary.user.mustChangePassword, true);
    await request('/appointments', { token: temporary.token, status: 403 });
    await User.updateOne({ _id: customer.user._id }, { temporaryPasswordExpiresAt: new Date(0) });
    await login(result.temporaryPassword, 401);
    await request('/auth/me', { token: temporary.token, status: 401 });
    await User.updateOne({ _id: customer.user._id }, { temporaryPasswordExpiresAt: new Date(result.expiresAt) });
    const change = (password, status = 200) => request('/auth/password', {
      method: 'PATCH', token: temporary.token, body: { current: result.temporaryPassword, password }, status
    });
    await change(result.temporaryPassword, 400);
    const permanent = randomBytes(14).toString('hex');
    const changed = await change(permanent);
    assert.equal(changed.data.user.mustChangePassword, false);
    await login(result.temporaryPassword, 401);
    customer = (await login(permanent)).data;
    await request('/appointments', { token: customer.token });
    assert.equal((await request('/customers/password-help', { token: admin.token })).data.items.some(entry => entry.phone === phone), false);
  });

  await t.test('Thanh toán đặt lịch: trạng thái khung giờ, giữ chỗ, đối soát và cấn trừ đúng một lần', async context => {
    const day = today();
    context.mock.timers.enable({ apis: ['Date'], now: +utc(day, 600) });
    await Settings.updateOne({ key: 'shop' }, { bankName: 'Ngân hàng kiểm thử', bankAccount: '0123456789',
      accountName: 'BARBERHUB TEST', bookingQr: { url: 'https://images.example.test/qr.png', publicId: 'barberhub/test-qr' } });
    const body = { serviceIds: [String(service._id)], barberId: barber.user._id, day, time: '13:00', requestId: 'payment-first' };
    const post = (body, status = 201) => request('/appointments', { method: 'POST', token: customer.token, body, status });
    const [hold, repeated] = await Promise.all([post(body), post(body)]);
    assert.equal(hold.data._id, repeated.data._id);
    assert.equal(hold.data.payment.status, 'unpaid');
    assert.equal(hold.data.payment.amount, service.price);
    assert.equal(+new Date(hold.data.payment.expiresAt) - Date.now(), 15 * 60000);
    const { data: grid } = await request('/appointments/availability', { method: 'POST', token: customer.token, body });
    assert.equal(grid.slots.find(slot => slot.time === '09:00').status, 'past');
    assert.equal(grid.slots.find(slot => slot.time === '13:00').status, 'full');
    assert.equal(grid.slots.find(slot => slot.time === '13:30').status, 'available');
    assert.equal(grid.slots.find(slot => slot.time === '19:55').status, 'outside');
    const path = `/appointments/${hold.data._id}`;
    await request(path + '/checkout', { token: desk.token, status: 403 });
    const { data: checkout } = await request(path + '/checkout', { token: customer.token });
    assert.match(checkout.code, /^BH[A-F0-9]{24}$/);
    assert.equal(checkout.payment.qr.url, 'https://images.example.test/qr.png');
    await request(path + '/state', { method: 'PATCH', token: desk.token, body: { status: 'confirmed' }, status: 409 });
    await request(path + '/booking-payment', { method: 'PATCH', token: admin.token, body: { action: 'confirm' }, status: 409 });
    const submitted = await Promise.all([1, 2].map(() => request(path + '/checkout', { method: 'POST', token: customer.token })));
    assert.deepEqual(submitted.map(entry => entry.data.payment.status), ['review', 'review']);
    await request(path + '/booking-payment', { method: 'PATCH', token: desk.token, body: { action: 'confirm' }, status: 403 });
    const verify = () => request(path + '/booking-payment', { method: 'PATCH', token: admin.token, body: { action: 'confirm' } });
    const paid = await Promise.all([verify(), verify()]);
    assert.equal(paid[0].data.payment.confirmedAt, paid[1].data.payment.confirmedAt);
    assert.equal(paid[0].data.status, 'pending');
    await request(path + '/state', { method: 'PATCH', token: desk.token, body: { status: 'confirmed' } });
    const expiring = (await post({ ...body, time: '15:00', requestId: 'expired-hold' })).data;
    context.mock.timers.setTime(+utc(day, 780));
    const expired = await request(`/appointments/${expiring._id}/checkout`, { token: customer.token });
    assert.equal(expired.data.status, 'cancelled');
    assert.ok(expired.data.paymentExpiredAt);
    assert.equal(await Slot.countDocuments({ appointment: expiring._id }), 0);
    await request(`/appointments/${expiring._id}/checkout`, { method: 'POST', token: customer.token, status: 409 });
    await post({ ...body, time: '15:00', requestId: 'reclaimed-hold' });
    for (const [state, token] of [['arrived', desk.token], ['serving', barber.token], ['completed', barber.token]]) {
      await request(path + '/state', { method: 'PATCH', token, body: { status: state } });
    }
    const invoiceBody = { appointmentId: hold.data._id, requestId: 'credited-booking' };
    const { data: bill } = await request('/invoices', { method: 'POST', token: desk.token, body: invoiceBody, status: 201 });
    assert.equal(bill.prepaid, bill.total);
    await request(`/invoices/${bill._id}/pay`, { method: 'POST', token: desk.token, body: { method: 'cash' }, status: 409 });
    const before = (await request('/reports', { token: admin.token })).data;
    await request(`/invoices/${bill._id}/pay`, { method: 'POST', token: desk.token, body: { method: 'transfer' } });
    const after = (await request('/reports', { token: admin.token })).data;
    assert.equal(after.bookingReceipts, bill.total);
    assert.equal(after.prepaidApplied, bill.total);
    assert.equal(after.netCash, before.netCash);

    const pendingPath = `/appointments/${(await post({ ...body, time: '16:00', requestId: 'reject-hold' })).data._id}`;
    await request(pendingPath + '/checkout', { method: 'POST', token: customer.token });
    context.mock.timers.setTime(+utc(day, 810));
    assert.equal((await request(pendingPath + '/checkout', { token: customer.token })).data.payment.status, 'review');
    const rejected = await request(pendingPath + '/booking-payment', { method: 'PATCH', token: admin.token,
      body: { action: 'reject', note: 'Chưa thấy khoản chuyển.' } });
    assert.equal(rejected.data.status, 'cancelled');
    assert.equal(await Slot.countDocuments({ appointment: rejected.data._id }), 0);

    const refundablePath = `/appointments/${(await post({ ...body, time: '17:00', requestId: 'refund-paid' })).data._id}`;
    await request(refundablePath + '/checkout', { method: 'POST', token: customer.token });
    await request(refundablePath + '/booking-payment', { method: 'PATCH', token: admin.token, body: { action: 'confirm' } });
    const refund = { method: 'PATCH', token: admin.token, body: { action: 'refund', note: 'Đã hoàn qua ngân hàng.' } };
    const refunds = await Promise.all([request(refundablePath + '/booking-payment', refund), request(refundablePath + '/booking-payment', refund)]);
    assert.equal(refunds[0].data.status, 'cancelled');
    assert.equal(refunds[0].data.payment.refundedAt, refunds[1].data.payment.refundedAt);
    assert.equal((await request('/reports', { token: admin.token })).data.bookingRefunds, bill.total);
  });

  await t.test('Trang chủ đọc mẫu tóc, sản phẩm và combo từ dữ liệu công khai', async () => {
    const { data } = await request('/public/catalog');
    assert.equal(data.hairstyles.length, 3);
    assert.equal(data.products.length, 2);
    assert.equal(data.services.filter(row => row.components.length).length, 1);
    assert.ok(data.products.every(row => typeof row.available === 'boolean'));
    assert.equal(data.shop.bankAccount, undefined);
  });
});
