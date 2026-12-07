import { useState } from 'react';
import { ImagePlus, Plus, Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Field, Form, Head, Load, Notice, Pill } from '../components/UI.jsx';
import { useAuth } from '../contexts/Auth.jsx';
import { api, useData } from '../services/api.js';
import { date, money, roles, weekdays } from '../utils/format.js';
import { ImageModal } from './Manage.jsx';

const settingsFields = [
  ['name', 'Tên tiệm'], ['description', 'Giới thiệu', 'textarea'], ['address', 'Địa chỉ'], ['phone', 'Số điện thoại', 'tel'],
  ['email', 'Email', 'email']
];
const bankFields = [['bankCode', 'Mã ngân hàng (BIN hoặc mã VietQR)'], ['bankAccount', 'Số tài khoản'], ['bankName', 'Tên ngân hàng'], ['accountName', 'Tên chủ tài khoản']];
const socialFields = [['facebook', 'Đường dẫn Facebook', 'url'], ['instagram', 'Đường dẫn Instagram', 'url'], ['tiktok', 'Đường dẫn TikTok', 'url']];
const images = [['logo', 'Logo', 'logo'], ['banner', 'Ảnh trang chủ', 'banner'], ['bookingQr', 'Mã QR đặt lịch', 'booking-qr']];
const numeric = [['cancelHours', 'Số giờ tối thiểu để đổi hoặc hủy lịch'], ['earnEvery', 'VNĐ để tích 1 điểm (0 = tắt)'], ['pointValue', 'Giá trị 1 điểm (VNĐ)']];

function SettingsEditor({ shop, reload, refreshCatalog }) {
  const [hours, setHours] = useState(shop.hours);
  const [holidays, setHolidays] = useState(shop.holidays);
  const [holiday, setHoliday] = useState('');
  const [tiers, setTiers] = useState(shop.tiers);
  const [photo, setPhoto] = useState('');
  const [success, setSuccess] = useState('');
  const changeHour = (weekday, value) => {
    setHours(old => [...old.filter(item => item.weekday !== weekday), ...(value ? [{ weekday, ...value }] : [])]);
  };
  const saved = message => { setSuccess(message); reload(); refreshCatalog(); };
  const fields = rows => <div className="form-grid">{rows.map(([name, label, type]) => <Field key={name} name={name} label={label} type={type}
    defaultValue={shop[name] || ''} required={name === 'name'} />)}</div>;
  return <div className="stack">
    <Notice kind="success">{success}</Notice>
    <div className="panel stack"><h2>Hình ảnh thương hiệu</h2>
      <div className="form-grid">{images.map(([key, label, resource]) =>
        <div className="media-edit" key={key}>{shop[key]?.url && <img src={shop[key].url} alt={label} />}
          <button className="button secondary" onClick={() => setPhoto(resource)}><ImagePlus size={17} /> Cập nhật {key === 'bookingQr' ? label : label.toLowerCase()}</button></div>)}</div>
    </div>
    {photo && <ImageModal resource={photo} record="shop" onClose={() => setPhoto('')}
      onDone={() => { setPhoto(''); saved('Đã cập nhật ảnh thương hiệu.'); }} />}
    <div className="panel"><Form label="Lưu cài đặt tiệm" onSave={async form => {
      const values = Object.fromEntries(form);
      for (const [key] of numeric) values[key] = Number(values[key]);
      await api.put('/settings', { ...values, hours, holidays, tiers }); saved('Đã lưu cài đặt tiệm.');
    }}>
      <h2>Thông tin tiệm</h2>{fields(settingsFields)}
      <h2>Mạng xã hội</h2>{fields(socialFields)}
      <h2>Giờ làm việc</h2>
      <div className="hour-editor">{[1, 2, 3, 4, 5, 6, 0].map(weekday => {
        const value = hours.find(item => item.weekday === weekday);
        return <div className="hour-line" key={weekday}><Field label={weekdays[weekday]} type="checkbox" checked={Boolean(value)}
          onChange={event => changeHour(weekday, event.target.checked ? { open: '09:00', close: '20:00' } : null)} />
          {value && <><Field label="Mở cửa" type="time" value={value.open} required onChange={event => changeHour(weekday, { ...value, open: event.target.value })} />
            <Field label="Đóng cửa" type="time" value={value.close} required onChange={event => changeHour(weekday, { ...value, close: event.target.value })} /></>}
        </div>;
      })}</div>
      <h2>Ngày nghỉ</h2><div className="inline-edit"><Field label="Chọn ngày" type="date" value={holiday} onChange={event => setHoliday(event.target.value)} />
        <button type="button" disabled={!holiday || holidays.includes(holiday)} className="button secondary" onClick={() => {
          setHolidays([...holidays, holiday].sort()); setHoliday('');
        }}><Plus size={16} /> Thêm ngày nghỉ</button></div>
      <div className="badges">{holidays.map(day => <button key={day} type="button" className="button secondary small" aria-label={`Bỏ ngày nghỉ ${date(day)}`}
        onClick={() => setHolidays(holidays.filter(item => item !== day))}>{date(day)} <Trash2 size={14} /></button>)}</div>
      <h2>Tài khoản nhận chuyển khoản</h2>
      <p className="field-hint">Thanh toán khi đặt lịch được bật khi có ảnh QR, tên ngân hàng, số tài khoản và tên chủ tài khoản.</p>{fields(bankFields)}
      <h2>Đặt lịch và tích điểm</h2>
      <div className="form-grid">{numeric.map(([name, label]) => <Field key={name} name={name} label={label}
        type="number" min={0} defaultValue={shop[name]} required />)}</div>
      <h2>Hạng thành viên</h2>
      {tiers.map((tier, index) => <div className="tier-editor" key={index}>
        {[['name', 'Tên hạng'], ['min', 'Điểm tích lũy tối thiểu'], ['perk', 'Quyền lợi']].map(([key, label]) =>
          <Field key={key} label={label} type={key === 'min' ? 'number' : 'text'} min={key === 'min' ? 0 : undefined}
            value={tier[key]} required={key !== 'perk'} onChange={event => setTiers(tiers.map((row, pos) => pos === index
              ? { ...row, [key]: key === 'min' ? Number(event.target.value) : event.target.value } : row))} />)}
        <button type="button" className="icon-button" aria-label="Bỏ hạng" onClick={() => setTiers(tiers.filter((_, pos) => pos !== index))}><Trash2 size={18} /></button>
      </div>)}
      <button type="button" className="button secondary self-start" onClick={() => setTiers([...tiers, { name: '', min: 0, perk: '' }])}><Plus size={16} /> Thêm hạng</button>
    </Form></div>
  </div>;
}

export function ShopSettings({ catalog }) {
  const source = useData('/settings', {}, true);
  return <><Head title="Cài đặt tiệm" /><Load source={source}>{shop => <SettingsEditor shop={shop} reload={source.reload} refreshCatalog={catalog.reload} />}</Load></>;
}

export function AccountProfile({ catalog }) {
  const auth = useAuth();
  const { user } = auth;
  const [success, setSuccess] = useState('');
  const [avatar, setAvatar] = useState(false);
  return <><Head title="Hồ sơ của tôi" />
    <Notice kind="success">{success}</Notice>
    <div className="contact-grid">
      {!user.mustChangePassword && <section className="panel stack"><h2>Thông tin cá nhân</h2>
        <p>{user.email} · {roles[user.role]}</p>
        {user.image?.url && <img className="profile-image" src={user.image.url} alt="" />}
        {user.role !== 'customer' && <button className="button secondary self-start" onClick={() => setAvatar(true)}><ImagePlus size={16} /> Đổi ảnh hồ sơ</button>}
        <Form onSave={async data => {
          const updated = await api.patch('/auth/me', Object.fromEntries(data));
          auth.setUser(updated); catalog.reload(); setSuccess('Đã cập nhật hồ sơ.');
        }}>
          <Field label="Họ và tên" name="name" defaultValue={user.name} maxLength={100} required />
          <Field label="Điện thoại" name="phone" type="tel" defaultValue={user.phone} />
          {user.role === 'barber' && <Field label="Giới thiệu" name="bio" type="textarea" defaultValue={user.bio} maxLength={800} />}
        </Form>
      </section>}
      <section className="panel stack"><h2>Đổi mật khẩu</h2>
        {user.mustChangePassword && <Notice kind="info">Hãy đổi mật khẩu tạm trước khi tiếp tục sử dụng tài khoản.</Notice>}
        <Form label="Đổi mật khẩu"
        onSave={async form => {
          const values = Object.fromEntries(form);
          if (values.password !== values.confirm) throw new Error('Mật khẩu nhập lại chưa khớp.');
          auth.accept(await api.patch('/auth/password', values)); setSuccess('Đã đổi mật khẩu.');
        }}>
        <Field label={user.mustChangePassword ? 'Mật khẩu tạm' : 'Mật khẩu hiện tại'} name="current" type="password" autoComplete="current-password" minLength={8} required />
        <Field label="Mật khẩu mới" name="password" type="password" autoComplete="new-password" minLength={8} required />
        <Field label="Nhập lại mật khẩu mới" name="confirm" type="password" autoComplete="new-password" minLength={8} required />
      </Form></section>
    </div>
    {avatar && <ImageModal resource="employees" record="me" onClose={() => setAvatar(false)}
      onDone={image => { auth.setUser({ ...user, image }); setAvatar(false); catalog.reload(); setSuccess('Đã cập nhật ảnh hồ sơ.'); }} />}
  </>;
}

export function Membership({ catalog }) {
  const source = useData('/membership', { limit: 1 });
  return <><Head title="Điểm và ưu đãi thành viên" /><Load source={source}>{data => <div className="stack">
    <div className="contact-grid">
      <section className="panel stack membership-card"><h2>{data.tier.name}</h2><strong>{data.user.points.toLocaleString('vi-VN')} điểm</strong>
        <p>Điểm khả dụng · {data.user.lifetimePoints.toLocaleString('vi-VN')} điểm đã tích lũy</p>
        {data.tier.perk && <p>{data.tier.perk}</p>}</section>
      <section className="panel stack"><h2>Cách tích và đổi điểm</h2>
        <p>{data.earnEvery ? `Tích 1 điểm cho mỗi ${money(data.earnEvery)} trên hóa đơn đủ điều kiện.` : 'Tiệm đang tạm dừng tích điểm.'}</p>
        <p>{data.pointValue ? `Mỗi điểm đổi được ${money(data.pointValue)} khi thanh toán tại tiệm.` : 'Tiệm đang tạm dừng đổi điểm.'}</p>
        <Link className="text-link" to="/quan-ly/hoa-don">Xem hóa đơn đã thanh toán</Link>
      </section>
    </div>
    <section className="panel stack"><h2>Các hạng thành viên</h2>
      {data.tiers.length === 0 && <p>Tiệm chưa thiết lập các mốc thành viên.</p>}
      {data.tiers.map(tier => <div className="tier-line" key={tier.min}><strong>{tier.name}</strong><Pill value="neutral">Từ {tier.min} điểm</Pill>
        <p>{tier.perk}</p></div>)}
    </section>
    <section className="panel stack"><h2>Ưu đãi đang áp dụng</h2>
      <Load source={catalog}>{({ promotions }) => promotions.length ? promotions.map(promo => <div className="tier-line" key={promo._id}>
        <strong>{promo.name}</strong><Pill value="arrived">{promo.code}</Pill>
        <p>Giảm {promo.kind === 'percent' ? `${promo.amount}%` : money(promo.amount)} · Đơn tối thiểu {money(promo.minimum)}
          {promo.cap > 0 && ` · Giảm tối đa ${money(promo.cap)}`} · Đến {date(promo.endDay)}</p>
      </div>) : <p>Chưa có ưu đãi đang áp dụng.</p>}</Load>
    </section>
  </div>}</Load></>;
}
