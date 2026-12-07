import { useState } from 'react';
import { ImagePlus, Plus } from 'lucide-react';
import { DataTable, Field, Form, Head, Load, Modal, Multi, Notice, Pill, SearchBox, Table, useAction } from '../components/UI.jsx';
import { Lookup } from '../components/Lookup.jsx';
import { useAuth } from '../contexts/Auth.jsx';
import { api, uploadImage, useData } from '../services/api.js';
import { date, money, movementKinds, options, roles, today, toOptions } from '../utils/format.js';

const statusOptions = [{ value: 'true', label: 'Đang hoạt động' }, { value: 'false', label: 'Ngừng hoạt động' }];
const retail = [{ value: 'retail', label: 'Hàng bán' }, { value: 'supply', label: 'Vật tư tiêu hao' }];
const yesNo = active => <Pill value={active ? 'paid' : 'void'}>{active ? 'Đang hoạt động' : 'Ngừng hoạt động'}</Pill>;
const shown = value => value || '—';
const simple = (name, label, type, extra) => ({ name, label, type, ...extra });

const resources = {
  hairstyles: {
    name: 'mẫu tóc', title: 'Mẫu tóc trang chủ', image: true,
    fields: [simple('description', 'Mô tả kiểu tóc', 'textarea', { maxLength: 500 }),
      simple('featuredOrder', 'Thứ tự hiển thị (số nhỏ xếp trước)', 'number', { max: 1000 })],
    columns: [['Mô tả kiểu tóc', row => shown(row.description)], ['Thứ tự', row => row.featuredOrder]]
  },
  categories: {
    name: 'danh mục', title: 'Danh mục dịch vụ', fields: [simple('description', 'Mô tả', 'textarea')],
    columns: [['Mô tả', row => shown(row.description)]]
  },
  services: {
    name: 'dịch vụ', title: 'Danh sách dịch vụ', image: true,
    fields: [simple('category', 'Danh mục', 'select', { source: 'categories', required: true }),
      simple('description', 'Mô tả', 'textarea'), simple('price', 'Giá (VNĐ)', 'number'),
      simple('duration', 'Thời lượng (phút)', 'number', { min: 5, max: 480, step: 5, fallback: 30 }),
      simple('components', 'Dịch vụ trong combo', 'multi', { source: 'simpleServices' })],
    columns: [['Loại', row => row.components.length ? 'Combo' : 'Dịch vụ đơn'], ['Giá', row => money(row.price)],
      ['Thời lượng', row => `${row.duration} phút`]]
  },
  products: {
    name: 'mặt hàng', title: 'Kho và sản phẩm', image: true,
    fields: [simple('sku', 'Mã SKU', 'text', { required: true }),
      simple('kind', 'Loại hàng', 'select', { options: retail, required: true, fallback: 'retail' }),
      simple('unit', 'Đơn vị', 'text', { required: true }), simple('price', 'Giá bán (VNĐ)', 'number'),
      simple('lowStock', 'Ngưỡng tồn thấp', 'number'), simple('description', 'Mô tả trên trang chủ', 'textarea', { maxLength: 900 })],
    columns: [['Mã SKU', row => row.sku], ['Loại hàng', row => row.kind === 'retail' ? 'Hàng bán' : 'Vật tư'],
      ['Giá bán', row => money(row.price)], ['Tồn kho', row => <>{row.stock} {row.unit} {row.stock <= row.lowStock && <Pill value="pending">Tồn thấp</Pill>}</>]]
  },
  suppliers: {
    name: 'nhà cung cấp', title: 'Nhà cung cấp',
    fields: [simple('phone', 'Số điện thoại', 'tel'), simple('email', 'Email', 'email'),
      simple('address', 'Địa chỉ'), simple('note', 'Ghi chú', 'textarea')],
    columns: [['Điện thoại', row => shown(row.phone)], ['Email', row => shown(row.email)], ['Địa chỉ', row => shown(row.address)]]
  },
  promotions: {
    name: 'khuyến mãi', title: 'Mã khuyến mãi',
    fields: [simple('code', 'Mã khuyến mãi', 'text', { required: true, maxLength: 30 }),
      simple('kind', 'Kiểu giảm', 'select', { options: options({ percent: 'Phần trăm', fixed: 'Số tiền cố định' }), fallback: 'percent' }),
      simple('amount', 'Mức giảm (% hoặc VNĐ)', 'number', { min: 1, fallback: 10 }), simple('minimum', 'Đơn tối thiểu (VNĐ)', 'number'),
      simple('cap', 'Mức giảm tối đa (0 = không giới hạn)', 'number'), simple('limit', 'Số lượt tối đa (0 = không giới hạn)', 'number'),
      simple('startDay', 'Ngày bắt đầu', 'date', { required: true, fallback: today() }),
      simple('endDay', 'Ngày kết thúc', 'date', { required: true, fallback: today() })],
    columns: [['Mã', row => row.code], ['Giảm', row => row.kind === 'percent' ? `${row.amount}%` : money(row.amount)],
      ['Thời hạn', row => `${date(row.startDay)} – ${date(row.endDay)}`],
      ['Đã dùng', row => `${row.used} / ${row.limit || 'Không giới hạn'}`]]
  },
  staff: {
    name: 'nhân viên', title: 'Quản lý nhân viên', image: true, imageResource: 'employees',
    fields: [simple('email', 'Email', 'email', { required: true }), simple('phone', 'Điện thoại', 'tel'),
      simple('role', 'Vai trò', 'select', { options: options({ receptionist: roles.receptionist, barber: roles.barber, admin: roles.admin }), fallback: 'barber' }),
      simple('password', 'Mật khẩu khởi tạo / mật khẩu mới', 'password', { minLength: 8 }),
      simple('bio', 'Giới thiệu', 'textarea'), simple('skills', 'Chuyên môn thợ cắt tóc', 'multi', { source: 'simpleServices' }),
      simple('baseSalary', 'Lương cơ bản (VNĐ)', 'number'), simple('allowance', 'Phụ cấp (VNĐ)', 'number'),
      simple('commissionRate', 'Hoa hồng dịch vụ (%)', 'number', { max: 100 })],
    columns: [['Email', row => row.email], ['Điện thoại', row => shown(row.phone)], ['Vai trò', row => roles[row.role]],
      ['Hoa hồng', row => `${row.commissionRate}%`]]
  },
  customers: {
    name: 'khách hàng', title: 'Quản lý khách hàng',
    fields: [simple('email', 'Email đăng nhập', 'email'), simple('phone', 'Điện thoại', 'tel'),
      simple('password', 'Mật khẩu khởi tạo (nếu tạo tài khoản)', 'password', { minLength: 8, onlyNew: true }),
      simple('note', 'Ghi chú nội bộ', 'textarea', { onlyAdmin: true })],
    columns: [['Email', row => row.email.endsWith('@barberhub.invalid') ? '—' : row.email],
      ['Điện thoại', row => shown(row.phone)], ['Điểm hiện có', row => row.points]]
  }
};

function OptionPicker({ field, row, value, onChange }) {
  const source = field.source === 'categories' ? '/catalog/categories' : '/catalog/services';
  const item = useData(field.type === 'multi' ? source : null, { limit: 100 });
  if (field.type === 'multi') return <Load source={item}>{data => <Multi label={field.label}
    options={toOptions(data.items.filter(service => !service.components.length && service._id !== row?._id))}
    value={value} onChange={onChange} />}</Load>;
  return <Lookup path={source} label={field.label} value={value} onChange={onChange} required={field.required}
    initial={row && value ? { _id: value, name: 'Danh mục hiện tại' } : undefined} />;
}

function RecordEdit({ config, path, row, admin, onDone, onClose }) {
  const [links, setLinks] = useState(() => Object.fromEntries(config.fields.filter(field => field.source).map(field =>
    [field.name, row?.[field.name] ?? (field.type === 'multi' ? [] : '')])));
  const fields = config.fields.filter(field => (!field.onlyNew || !row) && (!field.onlyAdmin || admin));
  return <Modal title={`${row ? 'Sửa' : 'Thêm'} ${config.name}`} onClose={onClose}>
    <Form onClose={onClose} onSave={async data => {
      const body = { ...Object.fromEntries(data), ...links };
      if (admin) body.active = data.has('active');
      for (const field of fields.filter(field => field.type === 'number')) body[field.name] = Number(body[field.name]);
      if (row) await api.patch(`${path}/${row._id}`, body);
      else await api.post(path, body);
      onDone();
    }}>
      <Field name="name" label="Tên" defaultValue={row?.name || ''} required maxLength={100} />
      <div className="form-grid">{fields.map(({ fallback, source, onlyNew, onlyAdmin, ...field }) => source
        ? <OptionPicker key={field.name} field={{ ...field, source }} row={row} value={links[field.name]}
          onChange={value => setLinks({ ...links, [field.name]: value })} />
        : <Field key={field.name} {...field}
          required={field.required || field.type === 'number' || (!row && field.name === 'password' && path === '/staff')}
          min={field.min ?? (field.type === 'number' ? 0 : undefined)}
          defaultValue={field.name === 'email' && row?.email?.endsWith('@barberhub.invalid') ? '' :
            row?.[field.name] ?? fallback ?? (field.type === 'number' ? 0 : '')} />)}</div>
      {admin && <Field name="active" type="checkbox" label="Đang hoạt động" defaultChecked={row?.active ?? true} />}
    </Form>
  </Modal>;
}

export function ImageModal({ resource, record, title = 'Cập nhật ảnh', onDone, onClose }) {
  return <Modal title={title} onClose={onClose}><Form label="Tải ảnh lên" onClose={onClose} onSave={async form => {
    const file = form.get('image');
    if (!file?.size || file.size > 5 * 1024 * 1024) throw new Error('Hãy chọn ảnh có dung lượng tối đa 5 MB.');
    const image = await uploadImage(resource, record, file);
    onDone(image);
  }}><Field name="image" label="Chọn ảnh JPEG, PNG hoặc WebP (tối đa 5 MB)" type="file" required accept="image/jpeg,image/png,image/webp" /></Form></Modal>;
}

function CustomerHistory({ row, close }) {
  const source = useData(`/customers/${row._id}/history`, { limit: 100 });
  return <Modal title={`Lịch sử của ${row.name}`} onClose={close}><Load source={source}>{data => <div className="stack">
    <p>Hạng {data.tier.name} · {data.user.points} điểm khả dụng</p>
    <h3>Lịch hẹn</h3><Table rows={data.appointments.items} columns={[
      ['Ngày', item => date(item.day)], ['Dịch vụ', item => item.services.map(line => line.name).join(', ')],
      ['Trạng thái', item => <Pill value={item.status} />]
    ]} />
    <h3>Hóa đơn đã thanh toán</h3><Table rows={data.invoices.items} columns={[
      ['Mã hóa đơn', item => item.code], ['Ngày', item => date(item.paidAt)], ['Tổng tiền', item => money(item.total)]
    ]} />
  </div>}</Load></Modal>;
}

function PasswordHelpList({ close, choose }) {
  const [page, setPage] = useState(1);
  const source = useData('/customers/password-help', { page });
  return <Modal title="Yêu cầu hỗ trợ mật khẩu" onClose={close}>
    <DataTable source={source} setPage={setPage} empty="Chưa có yêu cầu đang chờ." columns={[
      ['Số điện thoại', row => row.phone], ['Ngày gửi', row => date(row.updatedAt)],
      ['Thao tác', row => <button className="button secondary small" onClick={() => choose(row.phone)}>Tìm tài khoản</button>]
    ]} />
  </Modal>;
}

function TemporaryPasswordModal({ row, phone, close }) {
  const [password, setPassword] = useState('');
  return <Modal title="Cấp mật khẩu tạm" onClose={close}>
    {password ? <div className="stack">
      <p>Giao mật khẩu này trực tiếp cho chủ tài khoản đã xác minh. Mật khẩu có hiệu lực 30 phút và cần đổi sau khi đăng nhập.</p>
      <Field label="Mật khẩu tạm" readOnly value={password} />
    </div> : <Form onClose={close} label="Cấp mật khẩu tạm" onSave={async form => {
      if (!form.has('verified')) throw new Error('Vui lòng xác minh chủ tài khoản trước.');
      const result = await api.post(`/customers/${row._id}/temporary-password`, { phone, verified: true });
      setPassword(result.temporaryPassword);
    }}>
      <div><strong>{row.name}</strong> · {row.email} · {row.phone}</div>
      <Field name="verified" type="checkbox" label="Tôi đã xác minh danh tính chủ tài khoản" required />
    </Form>}
  </Modal>;
}

export function Manage({ resource, showHead = true, onSpecial }) {
  const { user } = useAuth();
  const admin = user.role === 'admin';
  const config = resources[resource];
  const path = ['staff', 'customers'].includes(resource) ? `/${resource}` : `/catalog/${resource}`;
  const [filter, setFilter] = useState({ q: '', active: '', page: 1 });
  const [helpPhone, setHelpPhone] = useState('');
  const source = useData(path, { ...filter, ...(helpPhone && { phone: helpPhone }) }, true);
  const [modal, setModal] = useState(null);
  const [success, setSuccess] = useState('');
  const close = () => setModal(null);
  const done = () => { close(); source.reload(); setSuccess('Đã lưu thay đổi.'); };
  const add = <button className="button primary" onClick={() => setModal({ type: 'edit' })}><Plus size={17} /> Thêm {config.name}</button>;
  const columns = [
    ['Tên', row => <div className="item-name">{row.image?.url && <img src={row.image.url} alt="" />}<strong>{row.name}</strong></div>],
    ...config.columns, ['Trạng thái', row => yesNo(row.active)],
    ['Thao tác', row => <div className="row-actions">
      {admin && <button className="button secondary small" onClick={() => setModal({ type: 'edit', row })}>Chỉnh sửa</button>}
      {admin && config.image && <button className="button secondary small" onClick={() => setModal({ type: 'image', row })}><ImagePlus size={15} /> Ảnh</button>}
      {admin && resource === 'customers' && <><button className="button secondary small" onClick={() => setModal({ type: 'history', row })}>Lịch sử</button>
        <button className="button secondary small" onClick={() => setModal({ type: 'points', row })}>Điều chỉnh điểm</button></>}
      {admin && resource === 'customers' && helpPhone && !source.loading && row.active && !row.email.endsWith('@barberhub.invalid') &&
        <button className="button secondary small" onClick={() => setModal({ type: 'temporaryPassword', row })}>Cấp mật khẩu tạm</button>}
      {resource === 'suppliers' && onSpecial && <button className="button secondary small" onClick={() => onSpecial(row)}>Lịch sử nhập hàng</button>}
    </div>]
  ];
  return <>
    {showHead ? <Head title={config.title}><div className="row-actions">
      {admin && resource === 'customers' && <button className="button secondary" onClick={() => setModal({ type: 'passwordHelp' })}>Yêu cầu hỗ trợ mật khẩu</button>}
      {add}
    </div></Head> : <div className="section-actions">{add}</div>}
    <Notice kind="success">{success}</Notice>
    <div className="panel table-panel"><div className="toolbar"><SearchBox value={filter.q} onChange={q => setFilter({ ...filter, q, page: 1 })} />
      {helpPhone && <button className="button secondary" onClick={() => { setHelpPhone(''); setFilter({ ...filter, page: 1 }); }}>Bỏ lọc {helpPhone}</button>}
      {admin && <Field label="Trạng thái" type="select" value={filter.active} options={statusOptions} placeholder="Tất cả trạng thái"
        onChange={event => setFilter({ ...filter, active: event.target.value, page: 1 })} />}
      {resource === 'products' && <Field label="Tồn thấp" type="checkbox" checked={filter.low === 'true'}
        onChange={event => setFilter({ ...filter, low: event.target.checked ? 'true' : '', page: 1 })} />}
      {resource === 'products' && <Field label="Loại hàng" type="select" value={filter.kind || ''} options={retail} placeholder="Tất cả loại hàng"
        onChange={event => setFilter({ ...filter, kind: event.target.value, page: 1 })} />}
    </div><DataTable source={source} columns={columns} setPage={page => setFilter({ ...filter, page })} /></div>
    {modal?.type === 'edit' && <RecordEdit config={config} path={path} row={modal.row} admin={admin} onClose={close} onDone={done} />}
    {modal?.type === 'image' && <ImageModal resource={config.imageResource || resource} record={modal.row._id} onClose={close} onDone={done} />}
    {modal?.type === 'history' && <CustomerHistory row={modal.row} close={close} />}
    {modal?.type === 'passwordHelp' && <PasswordHelpList close={close} choose={phone => {
      setHelpPhone(phone); setFilter({ q: '', active: 'true', page: 1 }); close();
    }} />}
    {modal?.type === 'temporaryPassword' && <TemporaryPasswordModal row={modal.row} phone={helpPhone} close={close} />}
    {modal?.type === 'points' && <Modal title="Điều chỉnh điểm khả dụng" onClose={close}><Form onClose={close} onSave={async form => {
      await api.patch(`/customers/${modal.row._id}/points`, { points: Number(form.get('points')) }); done();
    }}><Field label="Điểm khả dụng mới" type="number" name="points" min={0} defaultValue={modal.row.points} required /></Form></Modal>}
  </>;
}

export function CatalogAdmin() {
  const [tab, setTab] = useState('services');
  return <><Head title="Dịch vụ và danh mục" /><div className="tabs">
    <button className={tab === 'services' ? 'selected' : ''} onClick={() => setTab('services')}>Dịch vụ và combo</button>
    <button className={tab === 'categories' ? 'selected' : ''} onClick={() => setTab('categories')}>Danh mục</button>
  </div><Manage key={tab} resource={tab} showHead={false} /></>;
}

const movementColumns = [
  ['Ngày', row => date(row.day)], ['Mặt hàng', row => row.product?.name || '—'], ['Nghiệp vụ', row => movementKinds[row.kind]],
  ['Thay đổi', row => row.delta > 0 ? `+${row.delta}` : row.delta], ['Tồn sau', row => row.balance],
  ['Nhà cung cấp', row => row.supplier?.name || '—'], ['Đơn giá nhập', row => row.kind === 'receipt' ? money(row.unitCost) : '—'],
  ['Ghi chú', row => shown(row.note)]
];

function StockForm({ close, done }) {
  const [kind, setKind] = useState('receipt');
  const [product, setProduct] = useState('');
  const [supplier, setSupplier] = useState('');
  const [requestId] = useState(() => crypto.randomUUID());
  return <Modal title="Ghi nhận biến động kho" onClose={close}><Form onClose={close} onSave={async form => {
    await api.post('/stock/movements', { ...Object.fromEntries(form), productId: product, supplierId: supplier, kind, requestId,
      quantity: Number(form.get('quantity')), unitCost: Number(form.get('unitCost') || 0) });
    done();
  }}>
    <Field label="Nghiệp vụ" type="select" value={kind} options={options({ receipt: 'Nhập kho', issue: 'Xuất kho', count: 'Kiểm kê' })}
      onChange={event => setKind(event.target.value)} />
    <Lookup path="/catalog/products" label="Mặt hàng" value={product} onChange={setProduct} required
      itemLabel={row => `${row.name} · Tồn ${row.stock}`} />
    {kind === 'receipt' && <><Lookup path="/catalog/suppliers" query={{ active: true }} label="Nhà cung cấp" value={supplier}
      onChange={setSupplier} required /><Field label="Đơn giá nhập (VNĐ)" name="unitCost" type="number" defaultValue={0} min={0} required /></>}
    <Field label={kind === 'count' ? 'Số lượng đếm được' : 'Số lượng'} type="number" name="quantity" min={kind === 'count' ? 0 : 1} required />
    <Field label="Ghi chú" name="note" type="textarea" maxLength={350} />
  </Form></Modal>;
}

export function Inventory({ supplierView = false }) {
  const [tab, setTab] = useState('products');
  const [supplier, setSupplier] = useState(null);
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState({ kind: '', page: 1 });
  const source = useData(supplierView ? supplier && '/stock/movements' : tab === 'history' ? '/stock/movements' : null,
    { ...filter, ...(supplierView && { supplier: supplier?._id, kind: 'receipt' }) }, true);
  if (supplierView) return <><Manage resource="suppliers" onSpecial={row => { setSupplier(row); setFilter({ kind: 'receipt', page: 1 }); }} />
    {supplier && <Modal title={`Nhập hàng từ ${supplier.name}`} onClose={() => setSupplier(null)}>
      <DataTable source={source} columns={movementColumns} setPage={page => setFilter({ ...filter, page })} />
    </Modal>}</>;
  return <><Head title="Kho và sản phẩm"><button className="button primary" onClick={() => setOpen(true)}><Plus size={18} /> Ghi nhận nhập, xuất, kiểm kê</button></Head>
    <div className="tabs"><button className={tab === 'products' ? 'selected' : ''} onClick={() => setTab('products')}>Mặt hàng</button>
      <button className={tab === 'history' ? 'selected' : ''} onClick={() => setTab('history')}>Biến động kho</button></div>
    {tab === 'products' ? <Manage resource="products" showHead={false} /> : <div className="panel table-panel">
      <div className="toolbar"><Field label="Nghiệp vụ" type="select" placeholder="Tất cả nghiệp vụ" options={options(movementKinds)}
        value={filter.kind} onChange={event => setFilter({ kind: event.target.value, page: 1 })} /></div>
      <DataTable source={source} columns={movementColumns} setPage={page => setFilter({ ...filter, page })} /></div>}
    {open && <StockForm close={() => setOpen(false)} done={() => { setOpen(false); setTab('history'); source.reload(); }} />}
  </>;
}

export function Finance() {
  const [filter, setFilter] = useState({ q: '', kind: '', page: 1, from: '', to: '' });
  const [requestId, setRequestId] = useState('');
  const source = useData('/cash', filter, true);
  const action = useAction(source.reload);
  const kinds = { income: 'Thu khác', expense: 'Chi phí' };
  const columns = [
    ['Ngày', row => date(row.day)], ['Loại', row => kinds[row.kind]], ['Phân loại', row => row.category],
    ['Số tiền', row => money(row.amount)], ['Ghi chú', row => shown(row.note)],
    ['Trạng thái', row => row.voided ? <Pill value="void" /> : <Pill value="paid">Đã ghi nhận</Pill>],
    ['Thao tác', row => !row.voided && <button className="button secondary small" onClick={() => action.ask('Hủy khoản thu chi',
      () => api.post(`/cash/${row._id}/void`), `Hủy khoản ${row.category} trị giá ${money(row.amount)}?`)}>Hủy ghi nhận</button>]
  ];
  return <><Head title="Thu chi" description="Ghi nhận khoản thu khác và chi phí của tiệm. Doanh thu bán hàng được lấy từ hóa đơn đã thanh toán.">
    <button className="button primary" onClick={() => setRequestId(crypto.randomUUID())}><Plus size={17} /> Ghi nhận khoản mới</button></Head>
    {action.node}<div className="panel table-panel"><div className="toolbar">
      <SearchBox value={filter.q} placeholder="Tìm phân loại" onChange={q => setFilter({ ...filter, q, page: 1 })} />
      <Field label="Loại" type="select" placeholder="Tất cả loại" options={options(kinds)} value={filter.kind}
        onChange={event => setFilter({ ...filter, kind: event.target.value, page: 1 })} />
      {['from', 'to'].map((key, index) => <Field key={key} label={index === 0 ? 'Từ ngày' : 'Đến ngày'} type="date"
        value={filter[key]} onChange={event => setFilter({ ...filter, [key]: event.target.value, page: 1 })} />)}
    </div><DataTable source={source} columns={columns} setPage={page => setFilter({ ...filter, page })} /></div>
    {requestId && <Modal title="Ghi nhận thu chi" onClose={() => setRequestId('')}><Form onClose={() => setRequestId('')} onSave={async form => {
      const body = Object.fromEntries(form);
      await api.post('/cash', { ...body, amount: Number(body.amount), requestId }); setRequestId(''); source.reload();
    }}><Field name="kind" label="Loại" type="select" options={options(kinds)} defaultValue="expense" />
      <Field name="category" label="Phân loại" required maxLength={100} />
      <Field name="amount" label="Số tiền (VNĐ)" type="number" min={1} required />
      <Field name="day" label="Ngày ghi nhận" type="date" defaultValue={today()} max={today()} required />
      <Field name="note" label="Ghi chú" type="textarea" maxLength={500} />
    </Form></Modal>}
  </>;
}

export function ReviewsAdmin() {
  const [filter, setFilter] = useState({ hidden: '', page: 1 });
  const [record, setRecord] = useState(null);
  const source = useData('/reviews', filter, true);
  const action = useAction(source.reload);
  return <><Head title="Quản lý đánh giá" />{action.node}
    <div className="panel table-panel"><div className="toolbar"><Field label="Hiển thị" type="select" value={filter.hidden} placeholder="Tất cả"
      options={options({ false: 'Đang hiển thị', true: 'Đã ẩn' })} onChange={event => setFilter({ hidden: event.target.value, page: 1 })} /></div>
      <DataTable source={source} setPage={page => setFilter({ ...filter, page })} columns={[
        ['Khách hàng', row => row.customerName], ['Thợ', row => row.barber?.name || '—'],
        ['Dịch vụ', row => `${row.serviceRating}/5 · ${row.services.map(item => item.name).join(', ')}`],
        ['Điểm thợ', row => `${row.barberRating}/5`], ['Nội dung', row => <>{shown(row.comment)}{row.reply && <small>Phản hồi: {row.reply}</small>}</>],
        ['Hiển thị', row => <Pill value={row.hidden ? 'void' : 'paid'}>{row.hidden ? 'Đã ẩn' : 'Đang hiển thị'}</Pill>],
        ['Thao tác', row => <div className="row-actions">
          <button className="button secondary small" onClick={() => setRecord(row)}>Phản hồi</button>
          <button className="button secondary small" onClick={() => action.ask(row.hidden ? 'Hiện đánh giá' : 'Ẩn đánh giá',
            () => api.patch(`/reviews/${row._id}`, { hidden: !row.hidden }))}>{row.hidden ? 'Hiện' : 'Ẩn'}</button>
        </div>]
      ]} />
    </div>
    {record && <Modal title="Phản hồi đánh giá" onClose={() => setRecord(null)}><Form onClose={() => setRecord(null)} label="Lưu phản hồi"
      onSave={async form => { await api.patch(`/reviews/${record._id}`, { reply: form.get('reply') }); setRecord(null); source.reload(); }}>
      <Field name="reply" label="Nội dung phản hồi" type="textarea" defaultValue={record.reply} maxLength={800} />
    </Form></Modal>}
  </>;
}
