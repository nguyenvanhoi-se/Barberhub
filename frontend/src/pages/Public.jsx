import { useState } from 'react';
import { ArrowRight, CalendarDays, Clock3, Mail, MapPin, Package, Phone, Scissors, Sparkles, UserRound } from 'lucide-react';
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Empty, Field, Form, Load, Notice, Pager, Pill } from '../components/UI.jsx';
import { useAuth } from '../contexts/Auth.jsx';
import { api, useData } from '../services/api.js';
import { date, money, weekdays } from '../utils/format.js';
import { BookingForm } from '../components/BookingForm.jsx';

const heroImage = '/barberhub-hero.jpg';
const hairstylePhotos = { fade: '/barberhub-fade.jpg', short: '/barberhub-short.jpg', sweep: '/barberhub-hero.jpg' };

function ServiceCards({ services }) {
  if (!services.length) return <Empty>Chưa có dịch vụ trong danh mục này.</Empty>;
  return <div className="service-cards">
    {services.map(service => <article className="service-card" key={service._id}>
      {service.image?.url ? <img className="service-photo" src={service.image.url} alt="" loading="lazy" /> : <div className="service-icon"><Scissors size={23} /></div>}
      <div className="service-card-content">
        {service.components.length > 0 && <Pill value="arrived">Combo</Pill>}
        <h3>{service.name}</h3><p>{service.description}</p>
        <div className="service-bottom"><strong>{money(service.price)}</strong><span><Clock3 size={15} /> {service.duration} phút</span></div>
        <Link to={`/dat-lich?dich-vu=${service._id}`} className="button secondary">Chọn dịch vụ</Link>
      </div>
    </article>)}
  </div>;
}

function TeamCards({ data }) {
  if (!data.barbers.length) return <Empty>Chưa có thông tin đội ngũ.</Empty>;
  return <div className="service-cards">{data.barbers.map(barber => <article className="service-card team-card" key={barber._id}>
    {barber.image?.url ? <img className="team-photo" src={barber.image.url} alt={barber.name} loading="lazy" />
      : <div className="team-placeholder"><UserRound size={42} strokeWidth={1.25} /></div>}
    <div className="service-card-content"><h3>{barber.name}</h3><p>{barber.bio}</p>
      <div className="badges">{data.services.filter(item => barber.skills.includes(item._id)).map(item =>
        <Pill key={item._id} value="neutral">{item.name}</Pill>)}</div>
      <Link className="button secondary" to={`/dat-lich?tho=${barber._id}`}>Đặt lịch với {barber.name}</Link>
    </div>
  </article>)}</div>;
}

export function Home({ catalog }) {
  const shop = catalog.data?.shop;
  return <>
    <section className="home-hero"><div className="container home-hero-grid">
      <div className="home-hero-copy">
        <h1>Tóc mới,<br /><span>chất riêng.</span></h1>
        <p>{shop?.description || 'Chọn kiểu tóc bạn thích, tìm thợ phù hợp và giữ chỗ theo giờ của bạn tại BarberHub.'}</p>
        <div className="hero-actions"><Link className="button primary" to="/dat-lich"><CalendarDays size={19} /> Đặt lịch ngay</Link>
          <Link to="/#mau-toc" className="button hero-secondary">Khám phá mẫu tóc <ArrowRight size={18} /></Link></div>
      </div>
      <div className="home-hero-photo"><img src={shop?.banner?.url || heroImage} alt="Tóc nam vuốt phồng được tạo kiểu tại tiệm cắt tóc" fetchPriority="high" /></div>
    </div></section>
    <section id="mau-toc" className="container home-section">
      <div className="section-heading"><div><h2>Mẫu tóc thịnh hành</h2><p>Chọn một kiểu để trao đổi với thợ trong buổi hẹn.</p></div>
        <Link className="plain-cta" to="/doi-ngu">Gặp đội ngũ <ArrowRight size={17} /></Link></div>
      <Load source={catalog}>{data => data.hairstyles?.length ? <div className="hairstyle-grid">
        {data.hairstyles.slice(0, 6).map((item, index) => {
          const image = item.image?.url || hairstylePhotos[item.imagePreset];
          return <article className="hairstyle-card" key={item._id}>
            {image ? <img src={image} alt={item.name} loading={index < 3 ? 'eager' : 'lazy'} /> :
              <div className="hairstyle-fallback"><Scissors size={38} /></div>}
            <div className="hairstyle-content"><h3>{item.name}</h3>{item.description && <p>{item.description}</p>}
              <Link className="hairstyle-link" to={`/dat-lich?mau=${encodeURIComponent(item.name)}`} aria-label={`Đặt lịch cho kiểu ${item.name}`}>
                <ArrowRight size={20} /></Link></div>
          </article>;
        })}
      </div> : <Empty>Tiệm đang cập nhật mẫu tóc.</Empty>}</Load>
    </section>
    <section id="dich-vu" className="home-section service-home"><div className="container">
      <div className="section-heading"><div><h2>Dịch vụ & bảng giá</h2><p>Xem giá và thời lượng trước khi đặt lịch.</p></div>
        <Link className="plain-cta" to="/dich-vu">Tất cả dịch vụ <ArrowRight size={17} /></Link></div>
      <Load source={catalog}>{data => <ServiceCards services={data.services.filter(item => !item.components.length).slice(0, 8)} />}</Load>
    </div></section>
    <section id="combo" className="container home-section">
      <div className="section-heading"><div><h2>Combo ưu đãi</h2><p>Kết hợp các dịch vụ trong cùng một lần hẹn.</p></div></div>
      <Load source={catalog}>{data => {
        const combos = data.services.filter(item => item.components.length);
        return <div className="stack">{combos.length ? <div className="combo-grid">{combos.map(item => {
          const parts = item.components.map(key => data.services.find(service => service._id === key)).filter(Boolean);
          const original = parts.reduce((sum, service) => sum + service.price, 0);
          return <article className="combo-card" key={item._id}>
            <span className="combo-icon"><Sparkles size={24} /></span>
            <div><h3>{item.name}</h3><p>{item.description || parts.map(service => service.name).join(' · ')}</p>
              <div className="combo-price"><strong>{money(item.price)}</strong>{original > item.price && <del>{money(original)}</del>}
                <span><Clock3 size={15} /> {item.duration} phút</span></div></div>
            <Link className="button combo-cta" to={`/dat-lich?dich-vu=${item._id}`}>Chọn combo <ArrowRight size={17} /></Link>
          </article>;
        })}</div> : <Empty>Chưa có combo đang mở bán.</Empty>}
          {data.promotions?.length > 0 && <div className="promotion-strip">{data.promotions.slice(0, 3).map(item =>
            <div key={item._id}><strong>{item.name}</strong> <Pill value="neutral">{item.code}</Pill>
              <small>Dùng tại quầy · Giảm {item.kind === 'percent' ? `${item.amount}%` : money(item.amount)}
                {item.cap ? ` · Tối đa ${money(item.cap)}` : ''}{item.minimum ? ` · Đơn từ ${money(item.minimum)}` : ''} · Đến {date(item.endDay)}</small>
            </div>)}</div>}
        </div>;
      }}</Load>
    </section>
    <section id="san-pham" className="home-section product-home"><div className="container">
      <div className="section-heading"><div><h2>Sản phẩm chăm sóc tóc</h2><p>Sản phẩm tạo kiểu và chăm sóc tóc có bán tại tiệm.</p></div>
        <Link className="plain-cta" to="/lien-he">Liên hệ cửa hàng <ArrowRight size={17} /></Link></div>
      <Load source={catalog}>{data => data.products?.length ? <div className="service-cards">
        {data.products.map(item => <article className="service-card product-card" key={item._id}>
          {item.image?.url ? <img className="product-photo" src={item.image.url} alt={item.name} loading="lazy" /> :
            <div className="product-photo product-placeholder"><Package size={40} strokeWidth={1.4} /></div>}
          <div className="service-card-content"><h3>{item.name}</h3><p>{item.description}</p>
            <div className="service-bottom"><strong>{money(item.price)}{item.unit ? <small> / {item.unit}</small> : ''}</strong>
              <Pill value={item.available ? 'paid' : 'void'}>{item.available ? 'Có tại tiệm' : 'Hết hàng'}</Pill></div>
          </div>
        </article>)}
      </div> : <Empty>Tiệm đang cập nhật sản phẩm.</Empty>}</Load>
    </div></section>
  </>;
}

export function Services({ catalog }) {
  const [category, setCategory] = useState('');
  return <section className="container public-section"><div className="section-heading"><div><h1>Dịch vụ & bảng giá</h1>
    <p>Chọn dịch vụ riêng lẻ hoặc combo cho buổi hẹn của bạn.</p></div></div>
    <Load source={catalog}>{data => <><div className="tabs" aria-label="Danh mục dịch vụ">
      {[{ _id: '', name: 'Tất cả' }, ...data.categories].map(item => <button key={item._id}
        className={category === item._id ? 'selected' : ''} aria-pressed={category === item._id} onClick={() => setCategory(item._id)}>{item.name}</button>)}
    </div><ServiceCards services={data.services.filter(service => !category || service.category === category)} /></>}</Load>
  </section>;
}

export function Team({ catalog }) {
  const [page, setPage] = useState(1);
  const reviews = useData('/public/reviews', { page, limit: 6 });
  return <section className="container public-section"><div className="section-heading"><div><h1>Đội ngũ cắt tóc</h1>
    <p>Chuyên môn và lịch hẹn của từng thợ.</p></div></div><Load source={catalog}>{data => <TeamCards data={data} />}</Load>
    <Load source={reviews}>{result => result.items.length > 0 && <div className="public-reviews stack">
      <h2>Đánh giá sau khi sử dụng dịch vụ</h2>
      <div className="service-cards">{result.items.map(item => <article className="panel stack" key={item._id}>
        <div><strong>{item.customerName}</strong> · {date(item.createdAt)}</div>
        <div className="badges"><Pill value="neutral">Dịch vụ {item.serviceRating}/5</Pill>
          <Pill value="neutral">{item.barber?.name || 'Thợ'} {item.barberRating}/5</Pill></div>
        {item.comment && <p>{item.comment}</p>}
        {item.reply && <p><strong>Phản hồi của tiệm</strong> {item.reply}</p>}
      </article>)}</div>
      <Pager result={result} onChange={setPage} />
    </div>}</Load>
  </section>;
}

export function Contact({ catalog }) {
  return <section className="container public-section"><div className="section-heading"><h1>Liên hệ</h1></div>
    <Load source={catalog}>{({ shop }) => <div className="contact-grid">
      <div className="panel stack"><h2>{shop.name}</h2>
        {shop.description && <p>{shop.description}</p>}
        {shop.address && <p className="icon-row"><MapPin size={18} />{shop.address}</p>}
        {shop.phone && <a className="icon-row" href={`tel:${shop.phone.replace(/[^+\d]/g, '')}`}><Phone size={18} />{shop.phone}</a>}
        {shop.email && <a className="icon-row" href={`mailto:${shop.email}`}><Mail size={18} />{shop.email}</a>}
        {!shop.address && !shop.phone && !shop.email && <Empty>Thông tin liên hệ đang được cập nhật.</Empty>}
      </div>
      <div className="panel stack"><h2>Giờ hoạt động</h2>
        {shop.hours.length ? <dl className="schedule-hours">{[...shop.hours].sort((a, b) => (a.weekday + 6) % 7 - (b.weekday + 6) % 7).map(item =>
          <div key={item.weekday}><dt>{weekdays[item.weekday]}</dt><dd>{item.open} – {item.close}</dd></div>)}</dl>
          : <Empty>Chưa có lịch hoạt động.</Empty>}
        {shop.holidays.length > 0 && <p>Ngày nghỉ: {shop.holidays.map(date).join(', ')}</p>}
      </div>
    </div>}</Load>
  </section>;
}

export function AuthPage({ register = false }) {
  const auth = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const next = location.state?.next;
  const destination = register ? '/' : typeof next === 'string' && next.startsWith('/') && !next.startsWith('//') ? next : '/quan-ly';
  if (auth.user) return <Navigate replace to={destination} />;
  const title = register ? 'Tạo tài khoản' : 'Đăng nhập';
  return <section className="container public-section auth-wrap"><div className="auth-card panel">
    <h1>{title}</h1>
    <Notice kind="success">{location.state?.notice}</Notice>
    <Form key={title} label={title} onSave={async data => {
      const credentials = Object.fromEntries(data);
      if (register && credentials.password !== credentials.confirm) throw new Error('Mật khẩu nhập lại chưa khớp.');
      const result = await api.post(register ? '/auth/register' : '/auth/login', credentials);
      auth.accept(result);
      navigate(destination, { replace: true });
    }}>
      {register && <><Field name="name" label="Họ và tên" autoComplete="name" required maxLength={100} />
        <Field name="phone" label="Số điện thoại" type="tel" autoComplete="tel" /></>}
      <Field name="email" label="Email" type="email" autoComplete="email" required />
      <Field name="password" label="Mật khẩu" type="password" autoComplete={register ? 'new-password' : 'current-password'} minLength={8} required />
      {!register && <Link className="text-link auth-forgot" to="/quen-mat-khau">Quên mật khẩu?</Link>}
      {register && <Field name="confirm" label="Nhập lại mật khẩu" type="password" autoComplete="new-password" minLength={8} required />}
    </Form>
    <p>{register ? 'Đã có tài khoản? ' : 'Chưa có tài khoản? '}
      <Link className="text-link" to={register ? '/dang-nhap' : '/dang-ky'} state={location.state}>{register ? 'Đăng nhập' : 'Đăng ký'}</Link></p>
  </div></section>;
}

export function PublicBooking({ catalog }) {
  const { user } = useAuth();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  return <section className="container public-section booking-wrap">
    <div className="section-heading"><div><h1>Đặt lịch cắt tóc</h1><p>Chọn dịch vụ, thợ và giờ còn trống.</p></div></div>
    {user?.role !== 'customer' ? <Notice>Bạn cần đăng nhập bằng tài khoản khách hàng để đặt lịch tại đây.</Notice>
      : <Load source={catalog}>{data => <BookingForm catalog={data} initial={{
        services: data.services.some(item => item._id === params.get('dich-vu')) ? [{ service: params.get('dich-vu') }] : [],
        barber: params.get('tho'), note: params.get('mau') ? `Kiểu tóc mong muốn: ${params.get('mau').slice(0, 120)}` : ''
      }} onDone={record => navigate(`/dat-lich/${record._id}/thanh-toan`, { replace: true })} />}</Load>}
  </section>;
}
