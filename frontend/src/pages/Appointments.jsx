import { useState } from 'react';
import { CalendarDays, Plus, UserRound } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../contexts/Auth.jsx';
import { DataTable, Field, Form, Head, Load, Modal, Multi, Notice, Pill, SearchBox, useAction } from '../components/UI.jsx';
import { BookingForm } from '../components/BookingForm.jsx';
import { api, useData } from '../services/api.js';
import { date, money, options, states, time, today, toOptions } from '../utils/format.js';
import { paymentStates } from './BookingCheckout.jsx';

const appointmentStates = Object.fromEntries(Object.entries(states).slice(0, 7));
const nextStates = {
  pending: [['confirmed', 'Xác nhận'], ['cancelled', 'Hủy lịch']],
  confirmed: [['arrived', 'Khách đã đến'], ['no_show', 'Không đến'], ['cancelled', 'Hủy lịch']],
  arrived: [['serving', 'Bắt đầu'], ['cancelled', 'Hủy lịch']],
  serving: [['completed', 'Hoàn thành']]
};
function ServicesModal({ record, catalog, close, done }) {
  const [services, setServices] = useState([]);
  return <Modal title="Thêm dịch vụ phát sinh" onClose={close}><Form label="Thêm dịch vụ" onClose={close} onSave={async () => {
    await api.post(`/appointments/${record._id}/services`, { serviceIds: services }); done();
  }}>
    <Multi label="Dịch vụ bổ sung" value={services} onChange={setServices}
      options={toOptions(catalog.services.filter(item => !record.services.some(line => line.service === item._id)))} />
  </Form></Modal>;
}

export function Appointments({ catalog, queue = false }) {
  const { user } = useAuth();
  const location = useLocation();
  const desk = ['admin', 'receptionist'].includes(user.role);
  const [filter, setFilter] = useState({ day: queue ? today() : '', q: '', status: '', barber: '', payment: '', page: 1 });
  const [modal, setModal] = useState(null);
  const [success, setSuccess] = useState(location.state?.booked ? 'Đã đặt lịch. Bạn có thể theo dõi xác nhận tại đây.' : '');
  const source = useData('/appointments', { ...filter, queue }, true);
  const update = values => setFilter(old => ({ ...old, page: 1, ...values }));
  const action = useAction(source.reload);
  const close = () => setModal(null);
  const done = () => { close(); source.reload(); setSuccess('Đã lưu thay đổi.'); };
  const modify = (record, state, label) => {
    action.ask(label, () => api.patch(`/appointments/${record._id}/state`, { status: state }), `${label} cho lịch của ${record.customerName}?`);
  };

  function rowActions(row) {
    const editable = ['pending', 'confirmed'].includes(row.status) && row.start && +new Date(row.start) > Date.now()
      && +new Date(row.start) - Date.now() >= (source.data?.cancelHours || 0) * 3600000;
    const valid = (nextStates[row.status] || []).filter(([state]) => {
      if (state === 'confirmed' && row.payment && row.payment.status !== 'paid') return false;
      if (state === 'cancelled' && row.payment && row.payment.status !== 'unpaid') return false;
      if (desk) return state !== 'serving' || row.barber;
      if (user.role === 'barber') return ['serving', 'completed'].includes(state);
      return state === 'cancelled' && editable;
    });
    return <div className="row-actions">
      {valid.map(([state, label]) => <button key={state} className={state === 'serving' || state === 'completed' ? 'button primary small' : 'button secondary small'}
        onClick={() => modify(row, state, label)}>{label}</button>)}
      {row.source === 'online' && ((desk && ['pending', 'confirmed', 'arrived'].includes(row.status)) || editable && user.role === 'customer')
        && <button className="button secondary small" onClick={() => setModal({ type: 'edit', row })}>Đổi lịch</button>}
      {user.role === 'customer' && row.source === 'online' && (row.payment || row.status === 'pending') &&
        <Link to={`/dat-lich/${row._id}/thanh-toan`} className="button secondary small">Xem thanh toán</Link>}
      {user.role === 'admin' && row.payment?.status === 'review' && row.status === 'pending' && <>
        <button className="button primary small" onClick={() => setModal({ type: 'confirmPayment', row })}>Đối soát chuyển khoản</button>
        <button className="button secondary small" onClick={() => setModal({ type: 'rejectPayment', row })}>Từ chối chuyển khoản</button>
      </>}
      {user.role === 'admin' && row.payment?.status === 'paid' && !row.payment.refundedAt &&
        ['pending', 'confirmed', 'arrived', 'no_show'].includes(row.status) &&
        <button className="button secondary small" onClick={() => setModal({ type: 'refundPayment', row })}>Ghi nhận hoàn tiền</button>}
      {desk && row.source === 'walkin' && row.status === 'arrived' && <button className="button secondary small"
        onClick={() => setModal({ type: 'assign', row })}>Phân công</button>}
      {desk && ['arrived', 'serving', 'completed'].includes(row.status) && !row.invoice && <button className="button secondary small"
        onClick={() => setModal({ type: 'services', row })}>Thêm dịch vụ</button>}
      {desk && row.status === 'completed' && (row.invoice
        ? <Link className="button secondary small" to={`/quan-ly/hoa-don/${row.invoice._id}`}>Xem hóa đơn</Link>
        : <Link className="button primary small" to={`/quan-ly/hoa-don?lich=${row._id}`} state={{ appointment: row }}>Lập hóa đơn</Link>)}
      {user.role === 'customer' && row.status === 'completed' && !row.reviewed &&
        <button className="button secondary small" onClick={() => setModal({ type: 'review', row })}>Đánh giá</button>}
    </div>;
  }
  const columns = [
    ['Lịch hẹn', row => <div><strong>{date(row.day)}</strong><small>{row.start ? time(row.start) : row.arrivedAt ? `Đến lúc ${time(row.arrivedAt)}` : 'Chưa có giờ'}</small></div>],
    ['Khách hàng', row => <div>{row.customerName}<small>{row.source === 'walkin' ? 'Khách trực tiếp' : 'Đặt lịch trước'}</small></div>],
    ['Dịch vụ', row => row.services.map(item => item.name).join(', ')],
    ['Thợ', row => row.barber?.name || 'Chưa phân công'],
    ['Trạng thái', row => <div className="row-actions"><Pill value={row.status} />{row.payment && <Pill
      value={row.payment.refundedAt ? 'void' : row.payment.status === 'review' ? 'pending' : row.payment.status}>
      {row.payment.refundedAt ? 'Đã hoàn tiền' : row.paymentExpiredAt ? 'Hết hạn thanh toán' : paymentStates[row.payment.status]}
    </Pill>}</div>],
    ['Thao tác', rowActions]
  ];
  const title = queue ? 'Hàng đợi phục vụ' : user.role === 'barber' ? 'Lịch hẹn được phân công' : user.role === 'customer' ? 'Lịch hẹn của tôi' : 'Quản lý lịch hẹn';
  return <>
    <Head title={title}>{desk && <button className="button primary" onClick={() => setModal({ type: queue ? 'walkin' : 'new' })}>
      <Plus size={18} />{queue ? 'Tiếp nhận khách' : 'Tạo lịch hẹn'}</button>}
      {user.role === 'customer' && <Link className="button primary" to="/dat-lich"><CalendarDays size={18} /> Đặt lịch mới</Link>}
    </Head>
    <Notice kind="success">{success}</Notice>{action.node}
    <div className="panel table-panel"><div className="toolbar">
      {desk && <SearchBox value={filter.q} onChange={q => update({ q })} placeholder="Tìm tên khách" />}
      <Field label="Ngày" type="date" value={filter.day} onChange={event => update({ day: event.target.value })} />
      {!queue && <Field label="Trạng thái" type="select" value={filter.status} options={options(appointmentStates)}
        placeholder="Tất cả trạng thái" onChange={event => update({ status: event.target.value })} />}
      {!queue && user.role === 'admin' && <Field label="Thanh toán đặt lịch" type="select" value={filter.payment}
        options={options(paymentStates)} placeholder="Tất cả giao dịch" onChange={event => update({ payment: event.target.value })} />}
      {desk && <Field label="Thợ cắt tóc" type="select" value={filter.barber} options={toOptions(catalog.data?.barbers || [])}
        placeholder="Tất cả thợ" onChange={event => update({ barber: event.target.value })} />}
    </div><DataTable source={source} columns={columns} setPage={page => update({ page })}
      empty={queue ? 'Chưa có khách trong hàng đợi.' : 'Chưa tìm thấy lịch hẹn.'} /></div>
    {modal && ['new', 'edit', 'walkin'].includes(modal.type) && <Modal title={{
      new: 'Tạo lịch hẹn', edit: 'Đổi lịch hẹn', walkin: 'Tiếp nhận khách trực tiếp'
    }[modal.type]} onClose={close}><Load source={catalog}>{data => <BookingForm catalog={data} initial={modal.row}
      onDone={done} onClose={close} desk={desk} walkin={modal.type === 'walkin'} />}</Load></Modal>}
    {modal?.type === 'assign' && <Modal title="Phân công thợ" onClose={close}><Load source={catalog}>{data => {
      const skills = modal.row.services.flatMap(item => {
        const service = data.services.find(service => service._id === item.service);
        return service?.components.length ? service.components : [item.service];
      });
      return <Form onClose={close} label="Phân công" onSave={async form => {
        await api.patch(`/appointments/${modal.row._id}/barber`, { barberId: form.get('barber') }); done();
      }}><Field label="Thợ cắt tóc" name="barber" type="select" required placeholder="Chọn thợ"
        options={toOptions(data.barbers.filter(person => skills.every(key => person.skills.includes(key))))} /></Form>;
    }}</Load></Modal>}
    {modal?.type === 'services' && catalog.data && <ServicesModal record={modal.row} catalog={catalog.data} close={close} done={done} />}
    {['confirmPayment', 'rejectPayment', 'refundPayment'].includes(modal?.type) && <Modal onClose={close} title={{
      confirmPayment: 'Xác nhận đã nhận tiền', rejectPayment: 'Từ chối xác nhận chuyển khoản', refundPayment: 'Ghi nhận hoàn tiền'
    }[modal.type]}><Form onClose={close} label="Xác nhận" onSave={async form => {
      const operation = { confirmPayment: 'confirm', rejectPayment: 'reject', refundPayment: 'refund' }[modal.type];
      await api.patch(`/appointments/${modal.row._id}/booking-payment`, { action: operation, note: form.get('note') ?? '' });
      done();
    }}>
      <p className="break-all">Mã chuyển khoản <strong>BH{modal.row._id.toUpperCase()}</strong></p>
      <p>Số tiền <strong>{money(modal.row.payment.amount)}</strong> · {modal.row.customerName}</p>
      {modal.type === 'confirmPayment' ? <p>Kiểm tra mã và số tiền trên sao kê trước khi xác nhận.</p> : <>
        {modal.type === 'refundPayment' && <p>Chỉ ghi nhận sau khi đã hoàn tiền qua ngân hàng. Lịch hẹn sẽ được hủy.</p>}
        <Field label="Lý do" name="note" type="textarea" maxLength={350} required />
      </>}
    </Form></Modal>}
    {modal?.type === 'review' && <Modal title="Đánh giá buổi hẹn" onClose={close}><Form onClose={close} label="Gửi đánh giá" onSave={async form => {
      await api.post('/reviews', { appointmentId: modal.row._id, serviceRating: +form.get('service'),
        barberRating: +form.get('barber'), comment: form.get('comment') });
      done();
    }}><p className="icon-row"><UserRound size={18} />{modal.row.barber?.name || 'Thợ đã phục vụ'}</p>
      <Field label="Điểm dịch vụ (1–5)" name="service" type="number" min={1} max={5} defaultValue={5} required />
      <Field label="Điểm của thợ (1–5)" name="barber" type="number" min={1} max={5} defaultValue={5} required />
      <Field label="Nhận xét" name="comment" type="textarea" maxLength={800} />
    </Form></Modal>}
  </>;
}
