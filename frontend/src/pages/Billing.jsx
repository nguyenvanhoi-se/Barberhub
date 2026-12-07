import { useState } from 'react';
import { CreditCard, Plus, Printer, Trash2 } from 'lucide-react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useAuth } from '../contexts/Auth.jsx';
import { DataTable, Field, Form, Head, Load, Modal, Notice, Pill, SearchBox, Table, useAction } from '../components/UI.jsx';
import { Lookup } from '../components/Lookup.jsx';
import { api, useData } from '../services/api.js';
import { date, money, time } from '../utils/format.js';

const paidStates = [{ label: 'Chờ thanh toán', value: 'unpaid' }, { label: 'Đã thanh toán', value: 'paid' }, { label: 'Đã hủy', value: 'void' }];

function InvoiceAmounts({ record }) {
  return <dl className="amounts">
    <div><dt>Tạm tính</dt><dd>{money(record.subtotal)}</dd></div>
    {record.discount > 0 && <div><dt>Khuyến mãi {record.promoCode}</dt><dd>−{money(record.discount)}</dd></div>}
    {record.pointDiscount > 0 && <div><dt>Đổi {record.pointsUsed} điểm</dt><dd>−{money(record.pointDiscount)}</dd></div>}
    {record.tip > 0 && <div><dt>Tiền tip</dt><dd>{money(record.tip)}</dd></div>}
    <div className="amount-total"><dt>Tổng thanh toán</dt><dd>{money(record.total)}</dd></div>
    {record.prepaid > 0 && <><div><dt>Đã chuyển khoản khi đặt lịch</dt><dd>{money(record.prepaid)}</dd></div>
      <div><dt>{record.status === 'paid' ? 'Đã thu thêm khi chốt hóa đơn' : 'Còn phải thu'}</dt>
        <dd>{money(record.total - record.prepaid)}</dd></div></>}
    {record.pointsEarned > 0 && <div><dt>Điểm tích lũy</dt><dd>+{record.pointsEarned} điểm</dd></div>}
  </dl>;
}

const lineColumns = [
  ['Mặt hàng', row => row.name], ['Đơn giá', row => money(row.unitPrice)],
  ['Số lượng', row => row.quantity], ['Thành tiền', row => money(row.unitPrice * row.quantity)]
];
const lines = items => items.map(row => ({ ...row, id: `${row.kind}/${row.item}` }));

function InvoiceForm({ initial, onClose, onDone }) {
  const [rowId, setRowId] = useState(initial?._id || '');
  const [customer, setCustomer] = useState('');
  const [appointment, setAppointment] = useState(initial);
  const [products, setProducts] = useState([]);
  const [key, setKey] = useState('');
  const [promo, setPromo] = useState('');
  const [points, setPoints] = useState(0);
  const [tip, setTip] = useState(0);
  const [preview, setPreview] = useState(null);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState('');
  const [requestId] = useState(() => crypto.randomUUID());
  const signature = JSON.stringify({ appointmentId: rowId, customerId: customer,
    products: products.map(item => ({ id: item._id, quantity: Number(item.quantity) })),
    promoCode: promo, points: Number(points), tip: Number(tip) });
  const current = preview?.signature === signature ? preview.record : null;
  async function quote() {
    setChecking(true); setError(''); setPreview(null);
    try { setPreview({ signature, record: await api.post('/invoices/preview', JSON.parse(signature)) }); }
    catch (problem) { setError(problem.message); }
    finally { setChecking(false); }
  }
  return <Modal title="Lập hóa đơn" onClose={onClose}><Form label="Lưu hóa đơn" onClose={onClose} onSave={async () => {
    if (!current) throw new Error('Xem lại tổng tiền do hệ thống tính trước khi lưu.');
    const invoice = await api.post('/invoices', { ...JSON.parse(signature), requestId });
    onDone(invoice._id);
  }}>
    <Lookup path="/appointments" query={{ status: 'completed' }} label="Lịch đã hoàn thành" value={rowId}
      onChange={(id, row) => { setRowId(id); setAppointment(row); }} initial={initial}
      itemLabel={row => `${row.customerName} · ${date(row.day)} ${time(row.start)}${row.invoice ? ' · Đã có hóa đơn' : ''}`} />
    {appointment && <p>{appointment.services?.map(item => item.name).join(', ')}</p>}
    {!rowId && <Lookup path="/customers" label="Khách hàng" value={customer} onChange={setCustomer} />}
    <Lookup path="/catalog/products" query={{ kind: 'retail', active: true }} label="Sản phẩm bán" value={key}
      itemLabel={row => `${row.name} · ${money(row.price)} · tồn ${row.stock}`} onChange={(id, row) => {
        setKey('');
        if (id && !products.some(item => item._id === id)) setProducts([...products, { ...row, quantity: 1 }]);
      }} />
    {products.map(row => <div className="line-edit" key={row._id}><strong>{row.name}</strong>
      <Field label="Số lượng" type="number" value={row.quantity} min={1} max={row.stock} required
        onChange={event => setProducts(products.map(item => item._id === row._id ? { ...item, quantity: event.target.value } : item))} />
      <button className="icon-button" type="button" aria-label={`Bỏ ${row.name}`} onClick={() => setProducts(products.filter(item => item !== row))}><Trash2 size={17} /></button>
    </div>)}
    <div className="form-grid">
      <Field label="Mã khuyến mãi" value={promo} onChange={event => setPromo(event.target.value)} />
      <Field label="Điểm sử dụng" type="number" min={0} value={points} onChange={event => setPoints(event.target.value)} />
      <Field label="Tiền tip (VNĐ)" type="number" min={0} value={tip} onChange={event => setTip(event.target.value)} />
    </div>
    <button className="button secondary self-start" type="button" onClick={quote} disabled={checking}>{checking ? 'Đang tính…' : 'Tính tổng tiền'}</button>
    <Notice>{error}</Notice>
    {current && <><Table rows={lines(current.items)} columns={lineColumns} /><InvoiceAmounts record={current} /></>}
  </Form></Modal>;
}

export function Invoices() {
  const { user } = useAuth();
  const desk = user.role !== 'customer';
  const [params] = useSearchParams();
  const { state } = useLocation();
  const navigate = useNavigate();
  const [open, setOpen] = useState(Boolean(desk && params.get('lich')));
  const [filter, setFilter] = useState({ page: 1, q: '', status: '' });
  const source = useData('/invoices', filter, true);
  const initial = state?.appointment || null;
  const rows = [
    ['Hóa đơn', row => <Link className="text-link" to={`/quan-ly/hoa-don/${row._id}`}><strong>{row.code}</strong></Link>],
    ['Khách hàng', row => row.customerName],
    ['Ngày lập', row => date(row.createdAt)],
    ['Tổng tiền', row => money(row.total)],
    ['Trạng thái', row => <Pill value={row.status} />],
    ['Thao tác', row => <Link className="button secondary small" to={`/quan-ly/hoa-don/${row._id}`}>Chi tiết</Link>]
  ];
  return <><Head title={desk ? 'Hóa đơn và bán hàng' : 'Hóa đơn của tôi'}>{desk && <button className="button primary" onClick={() => setOpen(true)}>
    <Plus size={18} /> Lập hóa đơn</button>}</Head>
    <div className="panel table-panel"><div className="toolbar">
      <SearchBox value={filter.q} placeholder="Tìm mã hóa đơn, tên khách" onChange={q => setFilter({ ...filter, q, page: 1 })} />
      {desk && <Field label="Trạng thái" type="select" value={filter.status} placeholder="Tất cả trạng thái" options={paidStates}
        onChange={event => setFilter({ ...filter, status: event.target.value, page: 1 })} />}
    </div><DataTable source={source} columns={rows} setPage={page => setFilter({ ...filter, page })} /></div>
    {open && <InvoiceForm initial={initial} onClose={() => setOpen(false)} onDone={id => navigate(`/quan-ly/hoa-don/${id}`)} />}</>;
}

function Transfer({ invoice, shop }) {
  if (!shop.bankCode || !shop.bankAccount || !shop.accountName) return <Notice kind="info">Tiệm chưa cấu hình mã QR chuyển khoản.</Notice>;
  const transferCode = invoice.code.replaceAll('-', '');
  const params = new URLSearchParams({ amount: invoice.total - (invoice.prepaid || 0), addInfo: transferCode, accountName: shop.accountName });
  const qr = `https://img.vietqr.io/image/${encodeURIComponent(shop.bankCode)}-${encodeURIComponent(shop.bankAccount)}-compact2.svg?${params}`;
  return <div className="transfer">
    <img src={qr} alt={`Mã QR chuyển khoản cho hóa đơn ${invoice.code}`} referrerPolicy="no-referrer" />
    <div><strong>{shop.bankName || shop.bankCode}</strong><p>{shop.bankAccount} · {shop.accountName}</p><p>Nội dung: {transferCode}</p>
      <p>Đối chiếu số tiền đã nhận trước khi xác nhận.</p></div>
  </div>;
}

export function InvoiceDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const source = useData(`/invoices/${id}`, {}, true);
  const [method, setMethod] = useState('cash');
  const [voidOpen, setVoidOpen] = useState(false);
  const action = useAction(source.reload);
  const desk = user.role !== 'customer';
  return <><Head title="Chi tiết hóa đơn"><Link className="button secondary" to="/quan-ly/hoa-don">Về danh sách</Link></Head>
    {action.node}<Load source={source}>{({ invoice, shop }) => <>
      <article className="panel receipt stack">
        <div className="receipt-top">
          <div>{shop.logo?.url && <img src={shop.logo.url} alt="" />}<h2>{shop.name}</h2>
            {shop.address && <p>{shop.address}</p>}{shop.phone && <p>{shop.phone}</p>}</div>
          <div><h3>{invoice.code}</h3><Pill value={invoice.status} /></div>
        </div>
        <dl className="details"><div><dt>Khách hàng</dt><dd>{invoice.customerName}</dd></div>
          <div><dt>Ngày lập</dt><dd>{date(invoice.createdAt)} · {time(invoice.createdAt)}</dd></div>
          {invoice.barber && <div><dt>Thợ</dt><dd>{invoice.barber.name}</dd></div>}
          {invoice.paidAt && <div><dt>Thanh toán</dt><dd>{invoice.paymentMethod === 'cash' ? 'Tiền mặt' : 'Chuyển khoản'} · {date(invoice.paidAt)} {time(invoice.paidAt)}</dd></div>}
          {invoice.cancelReason && <div><dt>Lý do hủy</dt><dd>{invoice.cancelReason}</dd></div>}
        </dl>
        <Table rows={lines(invoice.items)} columns={lineColumns} /><InvoiceAmounts record={invoice} />
      </article>
      <div className="row-actions invoice-actions"><button className="button secondary" onClick={() => window.print()}><Printer size={18} /> In hóa đơn</button>
        {desk && invoice.status === 'unpaid' && <button className="button secondary" onClick={() => setVoidOpen(true)}>Hủy hóa đơn</button>}</div>
      {desk && invoice.status === 'unpaid' && <div className="panel stack payment-panel"><h2>Thanh toán</h2>
        {invoice.prepaid > 0 && invoice.prepaid === invoice.total ? <>
          <Notice kind="info">Tiền chuyển khoản khi đặt lịch đã đủ để thanh toán hóa đơn này.</Notice>
          <button className="button primary self-start" onClick={() => action.ask('Chốt hóa đơn', () => api.post(`/invoices/${id}/pay`, { method: 'transfer' }),
            'Hóa đơn sẽ được chốt từ khoản chuyển khoản đã xác nhận. Khách không cần trả thêm.')}>Chốt hóa đơn</button>
        </> : <>
        <Field label="Phương thức" type="select" value={method} options={[{ value: 'cash', label: 'Tiền mặt' }, { value: 'transfer', label: 'Chuyển khoản' }]}
          onChange={event => setMethod(event.target.value)} />
        {method === 'transfer' && <Transfer invoice={invoice} shop={shop} />}
        <button className="button primary self-start" onClick={() => action.ask('Xác nhận đã nhận tiền',
          () => api.post(`/invoices/${id}/pay`, { method }), `Xác nhận đã nhận ${money(invoice.total - (invoice.prepaid || 0))} bằng ${method === 'cash' ? 'tiền mặt' : 'chuyển khoản'}.`)}>
          <CreditCard size={18} /> Xác nhận thanh toán</button>
      </>}</div>}
      {voidOpen && <Modal title="Hủy hóa đơn chưa thanh toán" onClose={() => setVoidOpen(false)}><Form label="Xác nhận hủy" onClose={() => setVoidOpen(false)}
        onSave={async form => { await api.post(`/invoices/${id}/void`, { reason: form.get('reason') }); setVoidOpen(false); source.reload(); }}>
        <Field name="reason" label="Lý do hủy" type="textarea" required maxLength={250} /></Form></Modal>}
    </>}</Load></>;
}
