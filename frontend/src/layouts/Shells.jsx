import { useState } from 'react';
import { CalendarDays, ChartNoAxesCombined, ClipboardList, Clock, ContactRound, CreditCard, LayoutDashboard, LogOut, Menu, Package, PanelLeftClose, PanelLeftOpen, Scissors, Settings, Sparkles, Star, Tags, Truck, UserRound, Users, Wallet, X } from 'lucide-react';
import { Link, NavLink, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/Auth.jsx';
import { Loading, Notice } from '../components/UI.jsx';
import { roles, weekdays } from '../utils/format.js';

export function Brand({ shop, dark = false }) {
  return <Link to="/" className={`brand ${dark ? 'brand-dark' : ''}`} aria-label="BarberHub, trang chủ">
    {shop?.logo?.url ? <img src={shop.logo.url} alt="" /> : <span className="brand-icon"><Scissors size={21} /></span>}
    <span>{shop?.name || 'BarberHub'}</span>
  </Link>;
}

export function PublicShell({ catalog }) {
  const { user } = useAuth();
  const [menu, setMenu] = useState(false);
  const shop = catalog.data?.shop;
  const hours = shop?.hours || [];
  const uniformHours = hours.length === 7 && hours.every(row => row.open === hours[0].open && row.close === hours[0].close);
  const socials = [['facebook', 'Facebook'], ['instagram', 'Instagram'], ['tiktok', 'TikTok']].filter(([key]) => shop?.[key]);
  return <div className="public-site">
    <header className="public-header"><div className="container public-nav">
      <Brand shop={shop} />
      <button className="icon-button mobile-menu" aria-expanded={menu} aria-controls="public-nav-links" aria-label="Menu" onClick={() => setMenu(!menu)}>{menu ? <X /> : <Menu />}</button>
      <nav id="public-nav-links" className={`public-links ${menu ? 'visible' : ''}`} aria-label="Điều hướng chính" onClick={() => setMenu(false)}>
        <Link to="/#mau-toc">Mẫu tóc</Link><NavLink to="/dich-vu">Dịch vụ</NavLink><Link to="/#combo">Combo</Link>
        <Link to="/#san-pham">Sản phẩm</Link><NavLink to="/lien-he">Liên hệ</NavLink>
      </nav>
      <div className="nav-actions">
        <Link className="nav-account" aria-label={user ? 'Tài khoản' : 'Đăng nhập'} to={user ? '/quan-ly' : '/dang-nhap'}>
          <UserRound size={17} /><span>{user ? 'Tài khoản' : 'Đăng nhập'}</span></Link>
        <Link className="button primary nav-book" to="/dat-lich"><CalendarDays size={16} /> Đặt lịch</Link>
      </div>
    </div></header>
    <main id="content"><Outlet /></main>
    <footer className="public-footer"><div className="container footer-inner">
      <div className="footer-about"><Brand shop={shop} dark /><h2>Về chúng tôi</h2>
        {shop?.description && <p>{shop.description}</p>}<Link to="/doi-ngu">Đội ngũ cắt tóc</Link></div>
      <div><h2>Liên hệ</h2>{shop?.address && <p>{shop.address}</p>}
        {shop?.phone && <p><a href={`tel:${shop.phone.replace(/[^+\d]/g, '')}`}>{shop.phone}</a></p>}
        {shop?.email && <p><a href={`mailto:${shop.email}`}>{shop.email}</a></p>}
        <p><Link to="/lien-he">Thông tin cửa hàng</Link></p>
        {socials.length > 0 && <nav aria-label="Mạng xã hội">{socials.map(([key, label]) =>
          <a key={key} href={shop[key]} target="_blank" rel="noreferrer">{label}</a>)}</nav>}
      </div>
      <div><h2>Giờ mở cửa</h2>
        {uniformHours ? <p>Hằng ngày · {hours[0].open} – {hours[0].close}</p> : hours.length ? <dl className="footer-hours">
          {[...hours].sort((a, b) => (a.weekday + 6) % 7 - (b.weekday + 6) % 7).map(row =>
            <div key={row.weekday}><dt>{weekdays[row.weekday]}</dt><dd>{row.open} – {row.close}</dd></div>)}
        </dl> : <p>Đang cập nhật giờ hoạt động.</p>}
        <p><Link to="/dat-lich">Đặt lịch cắt tóc</Link></p>
      </div>
    </div></footer>
  </div>;
}

export const menus = [
  ['Tổng quan', [
    ['', 'Tổng quan', LayoutDashboard, ['admin']],
    ['lich-hen', 'Lịch hẹn', CalendarDays, ['admin', 'receptionist', 'barber', 'customer']],
    ['hang-doi', 'Hàng đợi', ClipboardList, ['admin', 'receptionist']],
    ['hoa-don', 'Hóa đơn', CreditCard, ['admin', 'receptionist', 'customer']],
    ['thanh-vien', 'Điểm thành viên', Star, ['customer']]
  ]],
  ['Quản lý tiệm', [
    ['dich-vu', 'Dịch vụ và danh mục', Scissors, ['admin']],
    ['mau-toc', 'Mẫu tóc trang chủ', Sparkles, ['admin']],
    ['nhan-vien', 'Nhân viên', Users, ['admin']],
    ['khach-hang', 'Khách hàng', ContactRound, ['admin', 'receptionist']],
    ['ca-lam', 'Ca làm và chấm công', Clock, ['admin', 'receptionist', 'barber']],
    ['luong', 'Lương và hoa hồng', Wallet, ['admin', 'receptionist', 'barber']]
  ]],
  ['Kho và tài chính', [
    ['kho', 'Kho và sản phẩm', Package, ['admin']],
    ['nha-cung-cap', 'Nhà cung cấp', Truck, ['admin']],
    ['khuyen-mai', 'Khuyến mãi', Tags, ['admin']],
    ['thu-chi', 'Thu chi', Wallet, ['admin']],
    ['bao-cao', 'Báo cáo', ChartNoAxesCombined, ['admin']]
  ]],
  ['Cài đặt', [
    ['danh-gia', 'Đánh giá', Star, ['admin']],
    ['cai-dat', 'Cài đặt tiệm', Settings, ['admin']],
    ['ho-so', 'Hồ sơ của tôi', UserRound, ['admin', 'customer', 'receptionist', 'barber']]
  ]]
];

export function Guard({ roles: allowed, children }) {
  const auth = useAuth();
  const location = useLocation();
  if (auth.loading) return <Loading />;
  if (auth.error) return <div className="container public-section"><Notice>{auth.error}</Notice><button className="button secondary" onClick={auth.restore}>Thử lại</button></div>;
  if (!auth.user) return <Navigate to="/dang-nhap" state={{ next: location.pathname + location.search }} replace />;
  if (auth.user.mustChangePassword && location.pathname !== '/quan-ly/ho-so') return <Navigate to="/quan-ly/ho-so" replace />;
  if (allowed && !allowed.includes(auth.user.role)) return <Navigate to="/quan-ly" replace />;
  return children || <Outlet />;
}

export function Workspace({ catalog }) {
  const { user, logout } = useAuth();
  const [compact, setCompact] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [error, setError] = useState('');
  const navigate = useNavigate();
  return <div className={`workspace ${compact ? 'workspace-compact' : ''}`}>
    <aside className={`sidebar ${mobileOpen ? 'open' : ''}`}>
      <div className="sidebar-brand"><Brand shop={catalog.data?.shop} dark />
        <button className="icon-button sidebar-toggle" onClick={() => setCompact(!compact)} aria-label={compact ? 'Mở rộng thanh bên' : 'Thu gọn thanh bên'}>
          {compact ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}</button>
        <button className="icon-button mobile-menu" onClick={() => setMobileOpen(false)} aria-label="Đóng thanh bên"><X size={19} /></button>
      </div>
      <nav aria-label="Điều hướng tài khoản">
        {menus.map(([group, links]) => {
          const available = links.filter(([, , , allowed]) => allowed.includes(user.role));
          return available.length > 0 && <div className="sidebar-group" key={group}><p>{group}</p>
            {available.map(([path, label, Icon]) => <NavLink key={path} title={label} end={path === ''} to={`/quan-ly${path ? '/' + path : ''}`}
              onClick={() => setMobileOpen(false)}><Icon size={18} /><span>{label}</span></NavLink>)}</div>;
        })}
        {user.role === 'customer' && <div className="sidebar-group"><NavLink to="/dat-lich" title="Đặt lịch mới"><CalendarDays size={18} /><span>Đặt lịch mới</span></NavLink></div>}
      </nav>
    </aside>
    {mobileOpen && <button onClick={() => setMobileOpen(false)} className="sidebar-overlay" aria-label="Đóng thanh bên" />}
    <div className="workspace-content"><header className="workspace-header">
      <button className="icon-button mobile-menu" onClick={() => setMobileOpen(!mobileOpen)} aria-label="Mở thanh bên"><Menu /></button>
      <Link to="/" className="shop-back">Trang khách hàng</Link>
      <div className="workspace-profile"><span className="avatar">{user.name[0]}</span><div><strong>{user.name}</strong><small>{roles[user.role]}</small></div></div>
      <button className="icon-button" aria-label="Đăng xuất" title="Đăng xuất" onClick={async () => {
        try { await logout(); } catch (problem) { setError(problem.message); }
        finally { navigate('/'); }
      }}><LogOut size={19} /></button>
    </header><main className="workspace-main"><Notice>{error}</Notice><Outlet /></main></div>
  </div>;
}
