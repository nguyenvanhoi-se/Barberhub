import { useEffect, useState } from 'react';
import { CalendarDays, Check, Copy, LockKeyhole } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { Form, Load, Notice, Pill } from '../components/UI.jsx';
import { api, useData } from '../services/api.js';
import { date, money, time } from '../utils/format.js';

export const paymentStates = { unpaid: 'Chưa thanh toán', review: 'Chờ xác nhận', paid: 'Đã thanh toán' };

function CheckoutDetails({ record, reload }) {
  const { payment } = record;
  const [now, setNow] = useState(Date.now);
  const [feedback, setFeedback] = useState('');
  const waiting = payment?.status === 'unpaid' && record.status !== 'cancelled';
  const reviewing = payment?.status === 'review';
  const refunded = Boolean(payment?.refundedAt);
  const expired = Boolean(record.paymentExpiredAt);
  const remaining = Math.max(0, Math.ceil((+new Date(payment?.expiresAt) - now) / 1000));
  useEffect(() => {
    if (!waiting && !reviewing) return;
    const timer = setInterval(() => {
      if (waiting) setNow(Date.now());
      else reload();
    }, waiting ? 1000 : 10000);
    return () => clearInterval(timer);
  }, [waiting, reviewing, reload]);
  useEffect(() => {
    if (waiting && remaining === 0) reload();
  }, [waiting, remaining, reload]);

  const total = payment?.amount ?? record.services.reduce((sum, line) => sum + (line.price || 0), 0);
  async function copy(value, label) {
    try { await navigator.clipboard.writeText(value); setFeedback(`Đã sao chép ${label}.`); }
    catch { setFeedback('Không thể sao chép tự động. Bạn có thể chọn và sao chép thông tin hiển thị.'); }
  }
  return <div className="checkout-grid">
    <section className="panel stack">
      <div className="checkout-section-head"><span className="booking-thumb-icon"><CalendarDays size={21} /></span><h2>Thông tin lịch hẹn</h2></div>
      <dl className="checkout-details">
        <div><dt>Mã đặt lịch</dt><dd className="break-all">{record.code}</dd></div>
        <div><dt>Khách hàng</dt><dd>{record.customerName}</dd></div>
        <div><dt>Email</dt><dd className="break-all">{record.customerEmail}</dd></div>
        <div><dt>Ngày và giờ</dt><dd>{date(record.day)} · {time(record.start)}</dd></div>
        {record.barber && <div><dt>Thợ cắt tóc</dt><dd>{record.barber.name}</dd></div>}
      </dl>
      <Pill value={record.status} />
      <ul className="checkout-services">{record.services.map(line => <li key={line.service}>
        <span><strong>{line.name}</strong><small>{line.duration} phút</small></span><span>{line.price !== undefined ? money(line.price) : 'Theo bảng giá'}</span>
      </li>)}</ul>
      <div className="booking-summary"><span>Tổng số tiền</span><strong>{money(total)}</strong></div>
    </section>
    <section className="panel stack">
      <div className="checkout-section-head"><span className="booking-thumb-icon"><LockKeyhole size={21} /></span><h2>Thanh toán</h2></div>
      {payment && <Pill value={refunded ? 'void' : payment.status === 'review' ? 'pending' : payment.status}>
        {refunded ? 'Đã hoàn tiền' : paymentStates[payment.status]}
      </Pill>}
      {expired && <Notice>Lịch đã hết thời gian giữ chỗ. Vui lòng chọn lịch mới.</Notice>}
      {record.status === 'cancelled' && !expired && !refunded && <Notice>Lịch hẹn đã được hủy.</Notice>}
      {refunded && <Notice kind="info">{payment.refundReason || 'Tiệm đã ghi nhận hoàn tiền.'}</Notice>}
      {!payment && record.status !== 'cancelled' && <Notice kind="info">
        {total ? 'Tiệm sẽ xác nhận lịch hẹn. Bạn có thể thanh toán tại cửa hàng.' : 'Lịch hẹn này không có khoản cần thanh toán.'}
      </Notice>}
      {reviewing && <Notice kind="info">Tiệm đang đối soát giao dịch. Chỗ của bạn tiếp tục được giữ trong lúc kiểm tra.</Notice>}
      {payment?.status === 'paid' && !refunded && <Notice kind="success">Tiệm đã xác nhận khoản chuyển khoản của bạn.</Notice>}
      {waiting && remaining > 0 && <>
        <Notice kind="info">Thời gian giữ chỗ còn {Math.floor(remaining / 60)} phút {String(remaining % 60).padStart(2, '0')} giây.</Notice>
        {payment.note && <Notice>{payment.note}</Notice>}
        <img className="booking-qr" src={payment.qr.url} alt="Mã QR chuyển khoản của tiệm" />
        <dl className="checkout-details">
          <div><dt>Ngân hàng</dt><dd>{payment.bankName}</dd></div>
          <div><dt>Số tài khoản</dt><dd>{payment.bankAccount}</dd></div>
          <div><dt>Chủ tài khoản</dt><dd>{payment.accountName}</dd></div>
          <div><dt>Số tiền</dt><dd>{money(payment.amount)}</dd></div>
          <div><dt>Nội dung chuyển khoản</dt><dd className="break-all">{record.code}</dd></div>
        </dl>
        <button className="button secondary" onClick={() => copy(
          `${payment.bankName}\n${payment.bankAccount}\n${payment.accountName}\n${payment.amount} VNĐ\n${record.code}`, 'thông tin chuyển khoản'
        )}>{feedback.startsWith('Đã') ? <Check size={18} /> : <Copy size={18} />} Sao chép thông tin chuyển khoản</button>
        <span role="status" className="field-hint">{feedback}</span>
        <Form label="Tôi đã thanh toán" onSave={async () => { await api.post(`/appointments/${record._id}/checkout`); reload(); }}>
          <p>Hãy nhập đúng số tiền và nội dung chuyển khoản trong ứng dụng ngân hàng.</p>
        </Form>
      </>}
      {record.status === 'cancelled' && <Link className="button primary self-start" to="/dat-lich">Đặt lịch mới</Link>}
      <Link className="text-link self-start" to="/quan-ly/lich-hen">Xem lịch hẹn của tôi</Link>
    </section>
  </div>;
}

export function BookingCheckout() {
  const { id } = useParams();
  const source = useData(`/appointments/${id}/checkout`, {}, true);
  return <section className="container public-section checkout-wrap">
    <div className="section-heading"><div><h1>Thanh toán đặt lịch</h1><p>Xem lại lịch hẹn và hướng dẫn thanh toán của tiệm.</p></div></div>
    <Load source={source}>{record => <CheckoutDetails record={record} reload={source.reload} />}</Load>
  </section>;
}
