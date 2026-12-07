import assert from 'node:assert/strict';
import test from 'node:test';
import { totals } from '../services/billing.js';
import { canChange, opening } from '../services/schedule.js';
import { addDays, fold, isoDay, monthBounds, today, utc } from '../utils/rules.js';

test('Ngày địa phương, ngày nhuận, ranh giới tháng và tìm tên tiếng Việt', () => {
  assert.equal(today(new Date('2026-12-06T17:00:00Z')), '2026-12-07');
  assert.equal(utc('2026-12-07', 540).toISOString(), '2026-12-07T02:00:00.000Z');
  assert.equal(addDays('2024-02-28', 1), '2024-02-29');
  assert.deepEqual(monthBounds('2026-12'), { start: '2026-12-01', end: '2027-01-01' });
  assert.throws(() => isoDay('2026-02-29'));
  assert.equal(fold('ĐẶNG Ánh'), 'dang anh');
});

test('Quy định ngày nghỉ, giờ hoạt động và thời hạn đổi/hủy', () => {
  const shop = { holidays: ['2026-12-14'], hours: [{ weekday: 1, open: '09:00', close: '20:00' }], cancelHours: 2 };
  assert.deepEqual(opening(shop, '2026-12-07'), [540, 1200]);
  assert.equal(opening(shop, '2026-12-14'), null);
  const record = { status: 'confirmed', customer: 'u1', start: utc('2026-12-07', 720) };
  const owner = { _id: 'u1', role: 'customer' };
  assert.equal(canChange(owner, record, shop, utc('2026-12-07', 600)), true);
  assert.equal(canChange(owner, record, shop, utc('2026-12-07', 601)), false);
  assert.equal(canChange({ ...owner, _id: 'u2' }, record, shop, utc('2026-12-07', 500)), false);
});

test('Hóa đơn tính giảm giá, điểm và tip theo dữ liệu máy chủ', () => {
  const args = {
    items: [{ unitPrice: 100000, quantity: 2 }],
    promotion: { active: true, kind: 'percent', amount: 20, cap: 30000, minimum: 100000,
      startDay: '2026-12-01', endDay: '2026-12-07', limit: 1, used: 0 },
    customer: { points: 10 }, shop: { pointValue: 1000, earnEvery: 10000 },
    points: 5, tip: 25000, day: '2026-12-07'
  };
  assert.deepEqual(totals(args), { subtotal: 200000, discount: 30000, pointDiscount: 5000, total: 190000, pointsEarned: 16 });
  assert.throws(() => totals({ ...args, points: 20 }), /không có đủ điểm/);
  assert.throws(() => totals({ ...args, day: '2026-12-08' }), /hết hiệu lực/);
  assert.throws(() => totals({ ...args, promotion: { ...args.promotion, used: 1 } }), /hết hiệu lực/);
});
