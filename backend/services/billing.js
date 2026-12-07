import { randomUUID } from 'node:crypto';
import { Appointment, Invoice, Movement, Product, Promotion, Review, Service, Supplier, User, settings } from '../models/index.js';
import { check, choice, cleanText, fold, id, integer, today } from '../utils/rules.js';
import { transaction } from './schedule.js';

export function promotionDiscount(promo, subtotal, day) {
  if (!promo) return 0;
  check(promo.active && day >= promo.startDay && day <= promo.endDay && (!promo.limit || promo.used < promo.limit)
    && subtotal >= promo.minimum, 'Mã khuyến mãi đã hết hiệu lực hoặc đơn hàng chưa đủ điều kiện.', 409);
  const amount = promo.kind === 'percent' ? Math.floor(subtotal * promo.amount / 100) : promo.amount;
  return Math.min(subtotal, amount, promo.cap || subtotal);
}

export function totals({ items, promotion, customer, shop, points, tip, day }) {
  const subtotal = items.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0);
  const discount = promotionDiscount(promotion, subtotal, day);
  check(points <= (customer?.points ?? 0), 'Khách không có đủ điểm.', 409);
  const pointDiscount = points * shop.pointValue;
  check((!points || shop.pointValue > 0) && pointDiscount <= subtotal - discount, 'Điểm quy đổi vượt giá trị có thể giảm.');
  const total = subtotal - discount - pointDiscount + tip;
  const pointsEarned = customer && shop.earnEvery ? Math.floor((total - tip) / shop.earnEvery) : 0;
  return { subtotal, discount, pointDiscount, total, pointsEarned };
}

async function prepare(body, session) {
  let appointment;
  if (body.appointmentId) {
    appointment = await Appointment.findById(id(body.appointmentId)).session(session);
    check(appointment?.status === 'completed', 'Chỉ lập hóa đơn cho lịch đã hoàn thành.');
  }
  const customerId = appointment ? appointment.customer : body.customerId && id(body.customerId);
  const customer = customerId ? await User.findOne({ _id: customerId, role: 'customer' }).session(session) : null;
  check(!customerId || customer, 'Không tìm thấy khách hàng.', 404);
  const items = [];
  const prepaid = appointment?.payment?.status === 'paid' && !appointment.payment.refundedAt ? appointment.payment.amount : 0;
  if (appointment) {
    const requested = await Service.find({ _id: { $in: appointment.services.map(item => item.service) } }).session(session);
    for (const line of appointment.services) {
      const service = requested.find(item => String(item._id) === String(line.service));
      check(service, 'Không tìm thấy dịch vụ của lịch hẹn.', 409);
      items.push({ kind: 'service', item: service._id, name: prepaid ? line.name : service.name,
        unitPrice: prepaid && line.price !== undefined ? line.price : service.price, quantity: 1 });
    }
  }
  const requested = body.products ?? [];
  check(Array.isArray(requested) && requested.length <= 50, 'Danh sách hàng bán không hợp lệ.');
  const products = new Map();
  for (const line of requested) {
    check(line && typeof line === 'object', 'Mặt hàng không hợp lệ.');
    const key = id(line.id);
    check(!products.has(key), 'Sản phẩm bị trùng.');
    products.set(key, integer(line.quantity, 1, 10000));
  }
  const available = await Product.find({ _id: { $in: [...products.keys()] }, kind: 'retail', active: true }).session(session);
  check(available.length === products.size, 'Có sản phẩm không được bán.');
  for (const product of available) {
    const quantity = products.get(String(product._id));
    check(product.stock >= quantity, `Không đủ tồn kho cho ${product.name}.`, 409);
    items.push({ kind: 'product', item: product._id, name: product.name, unitPrice: product.price, quantity });
  }
  check(items.length, 'Vui lòng thêm dịch vụ hoặc sản phẩm.');
  const promoCode = cleanText(body.promoCode ?? '', 30, false).toUpperCase();
  const promotion = promoCode ? await Promotion.findOne({ code: promoCode }).session(session) : null;
  check(!promoCode || promotion, 'Không tìm thấy mã khuyến mãi.');
  const shop = await settings(session);
  const points = integer(body.points ?? 0, 0, 1_000_000);
  const tip = integer(body.tip ?? 0);
  const computed = totals({ items, promotion, customer, shop, points, tip, day: today() });
  check(computed.total - tip >= prepaid, 'Mức giảm vượt phần chưa thanh toán của hóa đơn.', 409);
  return {
    appointment: appointment?._id, barber: appointment?.barber, customer: customer?._id,
    customerName: appointment?.customerName || customer?.name || 'Khách lẻ', items, promotion: promotion?._id, promoCode,
    pointsUsed: points, tip, prepaid, ...computed
  };
}

export const previewInvoice = body => transaction(session => prepare(body, session));

export async function makeInvoice(actor, body) {
  const requestId = cleanText(body.requestId, 80);
  const findExisting = () => Invoice.findOne({ actor: actor._id, requestId });
  try {
    return await transaction(async session => {
      const existing = await findExisting().session(session);
      if (existing) return existing;
      const data = await prepare(body, session);
      const invoice = new Invoice({
        ...data, actor: actor._id, requestId, search: fold(data.customerName), code: `BH-${randomUUID().slice(0, 12).toUpperCase()}`
      });
      return invoice.save({ session });
    });
  } catch (error) {
    if (error.code === 11000) {
      const previous = await findExisting();
      if (previous) return previous;
      check(false, 'Lịch này đã có hóa đơn.', 409);
    }
    throw error;
  }
}

export async function payInvoice(actor, invoiceId, method) {
  choice(method, ['cash', 'transfer']);
  return transaction(async session => {
    const invoice = await Invoice.findById(id(invoiceId)).session(session);
    check(invoice, 'Không tìm thấy hóa đơn.', 404);
    if (invoice.status === 'paid') {
      check(invoice.paymentMethod === method, 'Hóa đơn đã thanh toán bằng phương thức khác.', 409);
      return invoice;
    }
    check(invoice.status === 'unpaid', 'Hóa đơn đã bị hủy.', 409);
    check(!(invoice.prepaid && invoice.total === invoice.prepaid) || method === 'transfer',
      'Hóa đơn này đã được trả đủ bằng chuyển khoản khi đặt lịch.', 409);
    const shop = await settings(session);
    const customer = invoice.customer && await User.findById(invoice.customer).session(session);
    const promotion = invoice.promotion && await Promotion.findById(invoice.promotion).session(session);
    check(!invoice.promotion || promotion, 'Mã khuyến mãi không còn khả dụng.', 409);
    const now = new Date();
    const day = today(now);
    const computed = totals({
      items: invoice.items, promotion, customer, shop, points: invoice.pointsUsed, tip: invoice.tip, day
    });
    check(computed.discount === invoice.discount && computed.pointDiscount === invoice.pointDiscount,
      'Ưu đãi đã thay đổi. Hãy hủy hóa đơn đang chờ và lập lại.', 409);
    for (const line of invoice.items.filter(item => item.kind === 'product')) {
      const product = await Product.findOneAndUpdate(
        { _id: line.item, kind: 'retail', active: true, stock: { $gte: line.quantity } },
        { $inc: { stock: -line.quantity } }, { session, new: true });
      check(product, `${line.name} không đủ tồn kho hoặc đã ngừng bán.`, 409);
      await new Movement({
        product: product._id, invoice: invoice._id, actor: actor._id, kind: 'sale',
        delta: -line.quantity, balance: product.stock, day
      }).save({ session });
    }
    if (customer) {
      customer.points += computed.pointsEarned - invoice.pointsUsed;
      customer.lifetimePoints += computed.pointsEarned;
      await customer.save({ session });
    }
    if (promotion) {
      promotion.used += 1;
      await promotion.save({ session });
    }
    const barber = invoice.barber && await User.findById(invoice.barber).session(session);
    const serviceAmount = invoice.items.filter(item => item.kind === 'service').reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
    const serviceRevenue = computed.subtotal
      ? ((computed.total - invoice.tip) / computed.subtotal) * serviceAmount : 0;
    invoice.set({
      status: 'paid', paidAt: now, paymentMethod: method, paidBy: actor._id, pointsEarned: computed.pointsEarned,
      commission: barber ? Math.round(serviceRevenue * barber.commissionRate / 100) : 0
    });
    return invoice.save({ session });
  });
}

export async function voidInvoice(invoiceId, reason) {
  const invoice = await Invoice.findOneAndUpdate({ _id: id(invoiceId), status: 'unpaid' },
    { status: 'void', cancelReason: cleanText(reason, 250) }, { new: true });
  check(invoice, 'Chỉ được hủy hóa đơn chưa thanh toán.', 409);
  return invoice;
}

export async function moveStock(actor, body) {
  const requestId = body.requestId === undefined ? undefined : cleanText(body.requestId, 80);
  const request = requestId && { actor: actor._id, requestId };
  return transaction(async session => {
    if (request) {
      const existing = await Movement.findOne(request).session(session);
      if (existing) return existing;
    }
    const kind = choice(body.kind, ['receipt', 'issue', 'count']);
    const quantity = integer(body.quantity, kind === 'count' ? 0 : 1, 1_000_000);
    const product = await Product.findById(id(body.productId)).session(session);
    check(product, 'Không tìm thấy mặt hàng.', 404);
    const supplierId = kind === 'receipt' ? id(body.supplierId) : undefined;
    if (supplierId) {
      check(await Supplier.exists({ _id: supplierId, active: true }).session(session), 'Nhà cung cấp chưa hoạt động.');
    }
    const delta = kind === 'count' ? quantity - product.stock : kind === 'issue' ? -quantity : quantity;
    check(product.stock + delta >= 0, 'Số lượng xuất vượt tồn kho.', 409);
    product.stock += delta;
    await product.save({ session });
    return new Movement({
      product: product._id, actor: actor._id, requestId, supplier: supplierId, kind, delta, balance: product.stock,
      unitCost: kind === 'receipt' ? integer(body.unitCost ?? 0) : 0, day: today(), note: cleanText(body.note ?? '', 350, false)
    }).save({ session });
  }).catch(async error => {
    if (error.code === 11000 && request) {
      const existing = await Movement.findOne(request);
      if (existing) return existing;
    }
    throw error;
  });
}

export async function makeReview(actor, body) {
  const appointment = await Appointment.findOne({ _id: id(body.appointmentId), customer: actor._id, status: 'completed' });
  check(appointment, 'Chỉ có thể đánh giá lịch của bạn đã hoàn thành.', 403);
  return Review.create({
    appointment: appointment._id, customer: actor._id, customerName: actor.name.split(/\s+/).at(-1),
    barber: appointment.barber, services: appointment.services.map(item => ({ service: item.service, name: item.name })),
    serviceRating: integer(body.serviceRating, 1, 5), barberRating: integer(body.barberRating, 1, 5),
    comment: cleanText(body.comment ?? '', 800, false)
  });
}
