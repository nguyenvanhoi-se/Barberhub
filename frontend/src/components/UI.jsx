import { useEffect, useId, useRef, useState } from 'react';
import { AlertCircle, ChevronLeft, ChevronRight, LoaderCircle, Search, X } from 'lucide-react';
import { date, states } from '../utils/format.js';

export function Notice({ children, kind = 'error' }) {
  if (!children) return null;
  return <div className={`notice notice-${kind}`} role={kind === 'error' ? 'alert' : 'status'}>
    {kind === 'error' && <AlertCircle size={18} />}{children}</div>;
}
export const Loading = () => <div className="loading" role="status"><LoaderCircle className="animate-spin" size={19} /> Đang tải dữ liệu…</div>;
export const Empty = ({ children = 'Chưa có dữ liệu.' }) => <div className="empty">{children}</div>;
export function Load({ source, children, empty }) {
  if (source.loading && !source.data) return <Loading />;
  if (source.error) return <><Notice>{source.error}</Notice><button className="button secondary" onClick={() => source.reload()}>Thử lại</button></>;
  return source.data ? children(source.data) : empty || null;
}
export const Pill = ({ value, children }) => <span className={`pill pill-${value}`}>{children || states[value] || value}</span>;

function DateInput({ type, value, defaultValue, onChange, ...props }) {
  const [current, setCurrent] = useState(defaultValue || '');
  const shown = value ?? current;
  const formatted = shown && (type === 'date' ? date(shown) : shown.split('-').reverse().join('/'));
  return <span className="local-date-input">
    <input {...props} type={type} value={shown} onChange={event => {
      setCurrent(event.target.value);
      onChange?.(event);
    }} />
    {formatted && <span aria-hidden="true" className="local-date-value">{formatted}</span>}
  </span>;
}

export function Field({ label, type = 'text', options = [], placeholder, ...props }) {
  return <label className={`field ${type === 'checkbox' ? 'check-field' : ''}`}>
    {type !== 'checkbox' && <span>{label}</span>}
    {type === 'select' ? <select {...props}>
      {placeholder !== undefined && <option value="">{placeholder}</option>}
      {options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
    </select> : type === 'textarea' ? <textarea {...props} placeholder={placeholder} rows={3} /> :
      ['date', 'month'].includes(type) ? <DateInput {...props} type={type} /> :
        <input {...props} type={type} placeholder={placeholder} />}
    {type === 'checkbox' && <span>{label}</span>}
  </label>;
}

export function Multi({ label, options, value, onChange, disabled }) {
  return <fieldset className="multi" disabled={disabled}><legend>{label}</legend>
    {options.length ? options.map(item => <label key={item.value}><input type="checkbox" checked={value.includes(item.value)}
      onChange={event => onChange(event.target.checked ? [...value, item.value] : value.filter(key => key !== item.value))} />{item.label}</label>)
    : <small>Chưa có lựa chọn.</small>}
  </fieldset>;
}

export function Modal({ title, children, onClose }) {
  const dialog = useRef(null);
  const titleId = useId();
  useEffect(() => { const current = dialog.current; current.showModal(); return () => current.close(); }, []);
  return <dialog ref={dialog} className="modal" aria-labelledby={titleId} onCancel={event => { event.preventDefault(); onClose(); }}>
    <div className="modal-title"><h2 id={titleId}>{title}</h2><button type="button" aria-label="Đóng" className="icon-button" onClick={onClose}><X /></button></div>
    {children}
  </dialog>;
}

export function Form({ children, onSave, onClose, label = 'Lưu thay đổi' }) {
  const [status, setStatus] = useState({ busy: false, error: '' });
  async function submit(event) {
    event.preventDefault();
    if (status.busy) return;
    setStatus({ busy: true, error: '' });
    try { await onSave(new FormData(event.currentTarget)); setStatus({ busy: false, error: '' }); }
    catch (error) { setStatus({ busy: false, error: error.message }); }
  }
  return <form className="form" onSubmit={submit}>{children}<Notice>{status.error}</Notice>
    <div className="form-actions">{onClose && <button type="button" className="button secondary" onClick={onClose} disabled={status.busy}>Đóng</button>}
      <button className="button primary" disabled={status.busy}>{status.busy ? 'Đang xử lý…' : label}</button></div></form>;
}
export const Head = ({ title, children, description }) => <div className="page-heading">
  <div><h1>{title}</h1>{description && <p>{description}</p>}</div>{children}</div>;

export function Table({ rows, columns, empty }) {
  if (!rows?.length) return <Empty>{empty}</Empty>;
  return <div className="table-scroll"><table><thead><tr>{columns.map(([header]) => <th key={header} scope="col">{header}</th>)}</tr></thead>
    <tbody>{rows.map(row => <tr key={row._id || row.id || row.day}>{columns.map(([header, render]) =>
      <td key={header}>{render(row)}</td>)}</tr>)}</tbody></table></div>;
}

export function Pager({ result, onChange }) {
  const pages = Math.ceil(result.total / result.limit);
  if (pages < 2 && result.page === 1) return null;
  return <nav className="pager" aria-label="Phân trang"><span>{result.total} kết quả · Trang {result.page}/{Math.max(1, pages)}</span>
    <button className="icon-button" aria-label="Trang trước" onClick={() => onChange(result.page - 1)} disabled={result.page <= 1}><ChevronLeft /></button>
    <button className="icon-button" aria-label="Trang sau" onClick={() => onChange(result.page + 1)} disabled={result.page >= pages}><ChevronRight /></button>
  </nav>;
}
export function DataTable({ source, columns, setPage, empty }) {
  return <Load source={source}>{data => <><Table rows={data.items} columns={columns} empty={empty} />
    <Pager result={data} onChange={setPage} /></>}</Load>;
}
export const SearchBox = ({ value, onChange, placeholder = 'Tìm kiếm…' }) => <label className="search-box">
  <Search size={18} /><input aria-label={placeholder} value={value} placeholder={placeholder} onChange={event => onChange(event.target.value)} />
</label>;

export function useAction(onDone) {
  const [confirmation, setConfirmation] = useState(null);
  const [success, setSuccess] = useState('');
  return {
    ask: (title, work, description = 'Vui lòng xác nhận để tiếp tục.') => setConfirmation({ title, work, description }),
    node: <><Notice kind="success">{success}</Notice>{confirmation && <Modal title={confirmation.title} onClose={() => setConfirmation(null)}>
      <Form label="Xác nhận" onClose={() => setConfirmation(null)} onSave={async () => {
        await confirmation.work(); setConfirmation(null); setSuccess('Đã cập nhật thành công.'); onDone?.();
      }}><p>{confirmation.description}</p></Form>
    </Modal>}</>
  };
}
