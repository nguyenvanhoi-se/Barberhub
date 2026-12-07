import { useState } from 'react';
import { useData } from '../services/api.js';
import { Field, Notice } from './UI.jsx';

export function Lookup({ path, label, value, onChange, query = {}, initial, required = false, itemLabel = row => row.name }) {
  const [q, setQ] = useState('');
  const [saved, setSaved] = useState(initial);
  const list = useData(path, { ...query, q, limit: 35 }, true);
  const rows = list.data?.items || [];
  const items = saved && !rows.some(item => item._id === saved._id) ? [saved, ...rows] : rows;
  return <div className="lookup">
    <Field label={`Tìm ${label.toLowerCase()}`} value={q} onChange={event => setQ(event.target.value)} placeholder="Nhập tên để tìm thêm" />
    <Field label={label} type="select" value={value} required={required} placeholder={list.loading ? 'Đang tải…' : 'Chọn một mục'}
      options={items.map(row => ({ value: row._id, label: itemLabel(row) }))}
      onChange={event => {
        const item = items.find(row => row._id === event.target.value);
        setSaved(item); onChange(event.target.value, item);
      }} />
    <Notice>{list.error}</Notice>
  </div>;
}
