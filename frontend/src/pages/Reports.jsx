import { useState } from 'react';
import { Area, AreaChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { CalendarDays, CircleDollarSign, Clock3, ReceiptText } from 'lucide-react';
import { Field, Head, Load, Pill, Table } from '../components/UI.jsx';
import { useData } from '../services/api.js';
import { date, money, movementKinds } from '../utils/format.js';

const statusOrder = ['pending', 'confirmed', 'arrived', 'serving', 'completed', 'cancelled', 'no_show'];
const number = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 });
const axisAmount = value => value >= 1_000_000 ? `${number.format(value / 1_000_000)} triệu`
  : value >= 1000 ? `${number.format(value / 1000)} nghìn` : number.format(value);
const metrics = [
  ['Doanh thu', CircleDollarSign, data => money(data.revenue)],
  ['Hóa đơn đã thanh toán', ReceiptText, data => data.paidCount],
  ['Lịch hẹn trong kỳ', CalendarDays, data => data.appointments.reduce((sum, row) => sum + row.count, 0)],
  ['Khách đang chờ hôm nay', Clock3, data => data.queue]
];
const byItem = [['Mặt hàng', row => row.name], ['Số lượng', row => row.quantity], ['Doanh thu', row => money(row.revenue)]];
const finance = [
  ['Doanh thu dịch vụ và hàng bán', 'revenue'], ['Tiền tip đã nhận', 'tips'],
  ['Đã nhận khi đặt lịch', 'bookingReceipts'], ['Đã cấn trừ vào hóa đơn', 'prepaidApplied'], ['Đã hoàn tiền đặt lịch', 'bookingRefunds'],
  ['Thu khác', 'income'], ['Chi phí', 'expense'], ['Dòng tiền thuần', 'netCash']
];

function RevenueChart({ rows, report }) {
  return <div className="chart" role="img" aria-label="Biểu đồ doanh thu theo ngày. Số liệu chi tiết có ở bảng bên dưới.">
    <ResponsiveContainer width="100%" height={280}>
      <AreaChart data={rows} margin={{ top: 15, right: 18, bottom: 0, left: 4 }}>
        <CartesianGrid stroke="#e8e3f2" vertical={false} strokeDasharray="4 3" />
        <XAxis dataKey="day" tickFormatter={value => date(value).slice(0, 5)} tick={{ fontSize: 12 }} minTickGap={18} />
        <YAxis tickFormatter={axisAmount} width={72} tick={{ fontSize: 12 }} />
        <Tooltip formatter={value => money(value)} labelFormatter={date} />
        {report && <Legend />}
        <Area name="Doanh thu" dataKey="revenue" type="monotone" stroke="#6844e7" strokeWidth={2}
          fill="#ddd1ff" fillOpacity={0.85} isAnimationActive={false} />
        {report && <Area name="Thu khác" dataKey="income" type="monotone" stroke="#39735e" fill="#c8e2d8" fillOpacity={0.6} isAnimationActive={false} />}
        {report && <Area name="Chi phí" dataKey="expense" type="monotone" stroke="#975047" fill="#f5d8d1" fillOpacity={0.45} isAnimationActive={false} />}
      </AreaChart>
    </ResponsiveContainer>
  </div>;
}

export default function Reports({ report = false }) {
  const [range, setRange] = useState({ from: '', to: '' });
  const source = useData('/reports', range, true);
  return <><Head title={report ? 'Báo cáo và thống kê' : 'Tổng quan hoạt động'} />
    <div className="toolbar report-toolbar"><Field label="Từ ngày" type="date" value={range.from || source.data?.from || ''}
      onChange={event => setRange({ ...range, from: event.target.value })} />
      <Field label="Đến ngày" type="date" value={range.to || source.data?.to || ''}
        onChange={event => setRange({ ...range, to: event.target.value })} />
      {(range.from || range.to) && <button className="button secondary" onClick={() => setRange({ from: '', to: '' })}>14 ngày gần nhất</button>}
    </div>
    <Load source={source}>{data => <div className="stack">
      <div className="metric-grid">{metrics.map(([title, Icon, value]) => <div className="metric panel" key={title}>
        <span className="metric-icon"><Icon size={21} /></span><p>{title}</p><strong>{value(data)}</strong>
      </div>)}</div>
      <div className="dashboard-grid"><section className="panel stack"><h2>{report ? 'Doanh thu và dòng tiền' : 'Doanh thu theo ngày'}</h2>
        <p>{date(data.from)} – {date(data.to)}</p><RevenueChart rows={data.chart} report={report} />
        {report && <details><summary>Số liệu theo ngày</summary><Table rows={data.chart} columns={[
          ['Ngày', row => date(row.day)], ['Doanh thu', row => money(row.revenue)],
          ['Thu khác', row => money(row.income)], ['Chi phí', row => money(row.expense)]
        ]} /></details>}
      </section>
      <section className="panel stack"><h2>Trạng thái lịch hẹn</h2>
        <dl className="status-stats">{statusOrder.map(key => <div key={key}><dt><Pill value={key} /></dt>
          <dd>{data.appointments.find(row => row._id === key)?.count ?? 0}</dd></div>)}</dl>
      </section></div>
      {report && <>
        <div className="contact-grid">
          <section className="panel stack"><h2>Doanh thu dịch vụ</h2><Table rows={data.byItem.filter(row => row.kind === 'service')} columns={byItem} /></section>
          <section className="panel stack"><h2>Doanh thu sản phẩm</h2><Table rows={data.byItem.filter(row => row.kind === 'product')} columns={byItem} /></section>
        </div>
        <section className="panel stack"><h2>Doanh thu và hoa hồng theo thợ</h2><Table rows={data.byBarber} columns={[
          ['Nhân viên', row => row.name], ['Doanh thu dịch vụ', row => money(row.revenue)], ['Hoa hồng', row => money(row.commission)]
        ]} /></section>
        <div className="contact-grid">
          <section className="panel stack"><h2>Dòng tiền thực thu và chi</h2><dl className="amounts">
            {finance.map(([label, key]) => <div key={key}><dt>{label}</dt><dd>{money(data[key])}</dd></div>)}</dl></section>
          <section className="panel stack"><h2>Chi phí theo phân loại</h2><Table rows={data.expenses.map(row => ({ ...row, id: row.name }))}
            columns={[['Phân loại', row => row.name], ['Số tiền', row => money(row.amount)]]} /></section>
        </div>
        <div className="contact-grid">
          <section className="panel stack"><h2>Tổng tồn hiện tại</h2><Table rows={data.stock}
            columns={[['Loại hàng', row => row._id === 'retail' ? 'Hàng bán' : 'Vật tư'], ['Mặt hàng', row => row.items], ['Đơn vị tồn', row => row.stock]]} /></section>
          <section className="panel stack"><h2>Biến động kho trong kỳ</h2><Table rows={data.receipts} columns={[
            ['Nghiệp vụ', row => movementKinds[row._id]], ['Số lượt', row => row.count], ['Biến động', row => row.quantity],
            ['Giá trị nhập', row => row._id === 'receipt' ? money(row.value) : '—']
          ]} /></section>
        </div>
      </>}
      <section className="panel stack"><h2>Cảnh báo tồn kho thấp</h2><Table rows={data.lowStock} empty="Kho chưa có mặt hàng dưới ngưỡng cảnh báo." columns={[
        ['Mặt hàng', row => row.name], ['Mã SKU', row => row.sku],
        ['Tồn hiện tại', row => `${row.stock} ${row.unit}`], ['Ngưỡng cảnh báo', row => row.lowStock]
      ]} /></section>
    </div>}</Load>
  </>;
}
