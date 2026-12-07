import { useState } from 'react';
import { Plus } from 'lucide-react';
import { useAuth } from '../contexts/Auth.jsx';
import { DataTable, Field, Form, Head, Modal, Notice, Pill, SearchBox, useAction } from '../components/UI.jsx';
import { Lookup } from '../components/Lookup.jsx';
import { api, useData } from '../services/api.js';
import { date, hour, money, monthNow, options, time, today } from '../utils/format.js';

function ShiftForm({ row, close, done }) {
  const [employee, setEmployee] = useState(row?.employee?._id || '');
  return <Modal title={row ? 'Chỉnh sửa ca làm' : 'Phân ca làm việc'} onClose={close}>
    <Form onClose={close} onSave={async form => {
      const body = { ...Object.fromEntries(form), employee };
      if (row) await api.patch(`/personnel/shifts/${row._id}`, body);
      else await api.post('/personnel/shifts', body);
      done();
    }}>
      <Lookup path="/staff" query={{ active: true }} label="Nhân viên" value={employee} onChange={setEmployee} initial={row?.employee} required />
      <Field label="Ngày làm" type="date" name="day" min={today()} defaultValue={row?.day || today()} required />
      <div className="form-grid"><Field label="Bắt đầu" type="time" name="start" step={300} defaultValue={row ? hour(row.start) : '09:00'} required />
        <Field label="Kết thúc" type="time" name="end" step={300} defaultValue={row ? hour(row.end) : '20:00'} required /></div>
    </Form>
  </Modal>;
}

function LeaveForm({ admin, close, done }) {
  const [employee, setEmployee] = useState('');
  return <Modal title="Đăng ký nghỉ phép" onClose={close}><Form onClose={close} label="Gửi đơn" onSave={async form => {
    await api.post('/personnel/leave', { ...Object.fromEntries(form), employee }); done();
  }}>
    {admin && <Lookup path="/staff" query={{ active: true }} label="Nhân viên (bỏ trống nếu là bạn)" value={employee} onChange={setEmployee} />}
    <Field label="Ngày nghỉ" type="date" name="day" min={today()} defaultValue={today()} required />
    <Field label="Lý do" type="textarea" name="reason" maxLength={300} required />
  </Form></Modal>;
}

export function Shifts() {
  const { user } = useAuth();
  const admin = user.role === 'admin';
  const [tab, setTab] = useState('shifts');
  const [filter, setFilter] = useState({ page: 1, month: monthNow(), day: '', employee: '', status: '' });
  const [modal, setModal] = useState(null);
  const [success, setSuccess] = useState('');
  const source = useData(`/personnel/records/${tab}`, filter, true);
  const action = useAction(() => source.reload());
  const update = values => setFilter(old => ({ ...old, page: 1, ...values }));
  const close = () => setModal(null);
  const done = () => { close(); source.reload(); setSuccess('Đã lưu thay đổi.'); };
  const person = ['Nhân viên', row => row.employee?.name || '—'];
  const day = ['Ngày', row => date(row.day)];
  const columns = {
    shifts: [person, day, ['Giờ làm', row => `${hour(row.start)} – ${hour(row.end)}`], ['Thao tác', row => <div className="row-actions">
      {row.employee?._id === user._id && row.day === today() && <>
        <button className="button secondary small" onClick={() => action.ask('Chấm công vào ca',
          () => api.post('/personnel/attendance', { shiftId: row._id, action: 'in' }))}>Vào ca</button>
        <button className="button secondary small" onClick={() => action.ask('Chấm công kết thúc ca',
          () => api.post('/personnel/attendance', { shiftId: row._id, action: 'out' }))}>Ra ca</button>
      </>}
      {admin && row.day >= today() && <>
        <button className="button secondary small" onClick={() => setModal({ type: 'shift', row })}>Chỉnh sửa</button>
        <button className="button secondary small" onClick={() => action.ask('Xóa ca làm',
          () => api.delete(`/personnel/shifts/${row._id}`), `Xóa ca ngày ${date(row.day)} của ${row.employee?.name}?`)}>Xóa ca</button>
      </>}
    </div>]],
    attendance: [person, day, ['Vào ca', row => time(row.checkIn)], ['Ra ca', row => time(row.checkOut)],
      ['Trạng thái', row => <Pill value={row.checkOut ? 'completed' : 'serving'}>{row.checkOut ? 'Đã kết thúc ca' : 'Đang trong ca'}</Pill>]],
    leave: [person, day, ['Lý do', row => row.reason], ['Trạng thái', row => <Pill value={row.status}>{row.status === 'pending' ? 'Chờ duyệt' : undefined}</Pill>],
      ['Thao tác', row => admin && row.status === 'pending' && <div className="row-actions">
        {[['approved', 'Duyệt đơn'], ['rejected', 'Từ chối']].map(([status, label]) => <button key={status} className="button secondary small"
          onClick={() => action.ask(label, () => api.patch(`/personnel/leave/${row._id}`, { status }))}>{label}</button>)}</div>]]
  };
  return <><Head title="Ca làm và chấm công">
    <div className="row-actions">{admin && <button className="button primary" onClick={() => setModal({ type: 'shift' })}><Plus size={17} /> Phân ca</button>}
      <button className={admin ? 'button secondary' : 'button primary'} onClick={() => setModal({ type: 'leave' })}>Xin nghỉ phép</button></div>
  </Head><Notice kind="success">{success}</Notice>{action.node}
    <div className="tabs">{[['shifts', 'Ca làm'], ['attendance', 'Chấm công'], ['leave', 'Nghỉ phép']].map(([key, label]) =>
      <button key={key} className={tab === key ? 'selected' : ''} onClick={() => { setTab(key); update({ day: '', status: '' }); }}>{label}</button>)}</div>
    <div className="panel table-panel"><div className="toolbar">
      <Field label="Tháng" type="month" value={filter.month} onChange={event => update({ month: event.target.value, day: '' })} />
      <Field label="Ngày" type="date" value={filter.day} onChange={event => update({ day: event.target.value })} />
      {admin && <Lookup path="/staff" label="Nhân viên" value={filter.employee} onChange={employee => update({ employee })} />}
      {tab === 'leave' && <Field label="Trạng thái" type="select" value={filter.status} placeholder="Tất cả"
        options={options({ pending: 'Chờ duyệt', approved: 'Đã duyệt', rejected: 'Từ chối' })}
        onChange={event => update({ status: event.target.value })} />}
    </div><DataTable source={source} columns={columns[tab]} setPage={page => update({ page })} /></div>
    {modal?.type === 'shift' && <ShiftForm row={modal.row} close={close} done={done} />}
    {modal?.type === 'leave' && <LeaveForm close={close} done={() => { done(); setTab('leave'); }} />}
  </>;
}

export function Payroll() {
  const { user } = useAuth();
  const admin = user.role === 'admin';
  const [filter, setFilter] = useState({ page: 1, month: monthNow(), q: '' });
  const [record, setRecord] = useState(null);
  const source = useData('/personnel/payroll', filter, true);
  const rows = [
    ['Nhân viên', row => row.name], ['Ca đã chấm', row => `${row.attendance} / ${row.shifts}`],
    ['Giờ thực tế', row => `${row.hours.toLocaleString('vi-VN')} giờ`], ['Lương cơ bản', row => money(row.baseSalary)],
    ['Phụ cấp', row => money(row.allowance + row.additionalAllowance)], ['Thưởng', row => money(row.bonus)],
    ['Hoa hồng', row => money(row.commission)], ['Tổng lương', row => <strong>{money(row.total)}</strong>],
    ...(admin ? [['Thao tác', row => <button className="button secondary small" onClick={() => setRecord(row)}>Thưởng và phụ cấp</button>]] : [])
  ];
  return <><Head title="Lương và hoa hồng" description="Tổng hợp theo tháng. Hoa hồng chỉ ghi nhận khi hóa đơn đã thanh toán." />
    <div className="panel table-panel"><div className="toolbar">
      <Field label="Tháng tổng hợp" type="month" value={filter.month} onChange={event => setFilter({ ...filter, month: event.target.value, page: 1 })} />
      {admin && <SearchBox value={filter.q} placeholder="Tìm nhân viên" onChange={q => setFilter({ ...filter, q, page: 1 })} />}
    </div><DataTable source={source} columns={rows} setPage={page => setFilter({ ...filter, page })} /></div>
    {record && <Modal title={`Điều chỉnh lương của ${record.name}`} onClose={() => setRecord(null)}>
      <Form onClose={() => setRecord(null)} onSave={async form => {
        await api.put('/personnel/payroll/adjustment', { employee: record._id, month: record.month,
          bonus: Number(form.get('bonus')), allowance: Number(form.get('allowance')), note: form.get('note') });
        setRecord(null); source.reload();
      }}><Field label="Thưởng (VNĐ)" type="number" name="bonus" min={0} defaultValue={record.bonus} required />
        <Field label="Phụ cấp bổ sung (VNĐ)" type="number" name="allowance" min={0} defaultValue={record.additionalAllowance} required />
        <Field label="Ghi chú" type="textarea" name="note" maxLength={300} defaultValue={record.note} />
      </Form>
    </Modal>}
  </>;
}
