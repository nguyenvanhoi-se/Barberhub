import { lazy, Suspense, useEffect } from 'react';
import { Link, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { Loading } from './components/UI.jsx';
import { useAuth } from './contexts/Auth.jsx';
import { Guard, PublicShell, Workspace } from './layouts/Shells.jsx';
import { Appointments } from './pages/Appointments.jsx';
import { BookingCheckout } from './pages/BookingCheckout.jsx';
import { Recovery } from './pages/Recovery.jsx';
import { InvoiceDetail, Invoices } from './pages/Billing.jsx';
import { CatalogAdmin, Finance, Inventory, Manage, ReviewsAdmin } from './pages/Manage.jsx';
import { Payroll, Shifts } from './pages/Personnel.jsx';
import { AuthPage, Contact, Home, PublicBooking, Services, Team } from './pages/Public.jsx';
import { AccountProfile, Membership, ShopSettings } from './pages/Settings.jsx';
import { useData } from './services/api.js';

const Reports = lazy(() => import('./pages/Reports.jsx'));
const admins = ['admin'];
const desk = ['admin', 'receptionist'];
const staff = ['admin', 'receptionist', 'barber'];
const customer = ['customer'];
const invoiceRoles = [...desk, ...customer];
const restricted = (role, view) => <Guard roles={role}>{view}</Guard>;

function WorkspaceIndex() {
  const { user } = useAuth();
  return user.role === 'admin' ? <Reports /> : <Navigate replace to="/quan-ly/lich-hen" />;
}
function NotFound() {
  return <div className="container public-section stack"><h1>Không tìm thấy trang</h1>
    <Link className="button dark self-start" to="/">Về trang chủ</Link></div>;
}

export default function App() {
  const catalog = useData('/public/catalog', {}, true);
  const { pathname, hash } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  useEffect(() => {
    if (!hash) return;
    const frame = requestAnimationFrame(() => document.getElementById(hash.slice(1))?.scrollIntoView());
    return () => cancelAnimationFrame(frame);
  }, [pathname, hash, catalog.data]);
  return <Suspense fallback={<Loading />}><Routes>
    <Route element={<PublicShell catalog={catalog} />}>
      <Route index element={<Home catalog={catalog} />} />
      <Route path="dich-vu" element={<Services catalog={catalog} />} />
      <Route path="doi-ngu" element={<Team catalog={catalog} />} />
      <Route path="lien-he" element={<Contact catalog={catalog} />} />
      <Route path="dang-nhap" element={<AuthPage />} />
      <Route path="dang-ky" element={<AuthPage register />} />
      <Route path="quen-mat-khau" element={<Recovery catalog={catalog} />} />
      <Route path="dat-lich" element={restricted(customer, <PublicBooking catalog={catalog} />)} />
      <Route path="dat-lich/:id/thanh-toan" element={restricted(customer, <BookingCheckout />)} />
    </Route>
    <Route path="quan-ly" element={<Guard><Workspace catalog={catalog} /></Guard>}>
      <Route index element={<WorkspaceIndex />} />
      <Route path="lich-hen" element={<Appointments key="appointments" catalog={catalog} />} />
      <Route path="hang-doi" element={restricted(desk, <Appointments key="queue" catalog={catalog} queue />)} />
      <Route path="hoa-don" element={restricted(invoiceRoles, <Invoices />)} />
      <Route path="hoa-don/:id" element={restricted(invoiceRoles, <InvoiceDetail />)} />
      <Route path="khach-hang" element={restricted(desk, <Manage key="customers" resource="customers" />)} />
      <Route path="ca-lam" element={restricted(staff, <Shifts />)} />
      <Route path="luong" element={restricted(staff, <Payroll />)} />
      <Route path="thanh-vien" element={restricted(customer, <Membership catalog={catalog} />)} />
      <Route path="ho-so" element={<AccountProfile catalog={catalog} />} />
      <Route path="dich-vu" element={restricted(admins, <CatalogAdmin />)} />
      <Route path="mau-toc" element={restricted(admins, <Manage key="hairstyles" resource="hairstyles" />)} />
      <Route path="nhan-vien" element={restricted(admins, <Manage key="staff" resource="staff" />)} />
      <Route path="khuyen-mai" element={restricted(admins, <Manage key="promotions" resource="promotions" />)} />
      <Route path="kho" element={restricted(admins, <Inventory key="inventory" />)} />
      <Route path="nha-cung-cap" element={restricted(admins, <Inventory key="suppliers" supplierView />)} />
      <Route path="thu-chi" element={restricted(admins, <Finance />)} />
      <Route path="bao-cao" element={restricted(admins, <Reports report />)} />
      <Route path="danh-gia" element={restricted(admins, <ReviewsAdmin />)} />
      <Route path="cai-dat" element={restricted(admins, <ShopSettings catalog={catalog} />)} />
    </Route>
    <Route path="*" element={<NotFound />} />
  </Routes></Suspense>;
}
