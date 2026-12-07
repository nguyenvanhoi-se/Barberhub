import { Router } from 'express';
import * as accounts from '../controllers/accounts.js';
import * as bookingPayment from '../controllers/bookingPayment.js';
import * as catalog from '../controllers/catalog.js';
import * as staff from '../controllers/staff.js';
import * as operations from '../controllers/operations.js';
import { admin, allow, authenticate, desk, limit, requirePermanentPassword } from '../middlewares/access.js';
import { check, staffRoles } from '../utils/rules.js';
import { addServices, assignBarber, bookingAvailability, changeState, walkIn, writeBooking } from '../services/schedule.js';
import { makeInvoice, makeReview, moveStock, payInvoice, previewInvoice, voidInvoice } from '../services/billing.js';

const router = Router();
const customer = allow('customer');
const employee = allow(...staffRoles);
const appointmentWriter = allow('customer', 'receptionist', 'admin');
const invoiceReader = allow('customer', 'receptionist', 'admin');
const sensitive = limit(25, 15 * 60000);
const json = (fn, status = 200) => async (req, res) => res.status(status).json(await fn(req));
const retailForDesk = (req, _res, next) => {
  if (req.user.role === 'receptionist') {
    check(req.params.resource === 'products', 'Bạn không có quyền xem dữ liệu này.', 403);
    Object.defineProperty(req, 'query', { value: { ...req.query, active: 'true', kind: 'retail' }, configurable: true });
  }
  next();
};

router.get('/public/catalog', catalog.publicCatalog);
router.get('/public/reviews', operations.publicReviews);
router.post('/auth/register', sensitive, accounts.register);
router.post('/auth/login', sensitive, accounts.login);
router.post('/auth/password-help', limit(10, 60 * 60000), accounts.requestPasswordHelp);
router.use(authenticate);
router.get('/auth/me', accounts.profile);
router.patch('/auth/password', sensitive, accounts.changePassword);
router.post('/auth/logout', accounts.logout);
router.use(requirePermanentPassword);
router.patch('/auth/me', accounts.updateProfile);
router.get('/membership', customer, accounts.customerHistory);

router.get('/customers', desk, accounts.customerList);
router.post('/customers', desk, accounts.saveCustomer);
router.get('/customers/password-help', admin, accounts.passwordHelpList);
router.post('/customers/:id/temporary-password', admin, sensitive, accounts.issueTemporaryPassword);
router.patch('/customers/:id', admin, accounts.saveCustomer);
router.patch('/customers/:id/points', admin, accounts.adjustPoints);
router.get('/customers/:id/history', admin, accounts.customerHistory);
router.get('/catalog/:resource', desk, retailForDesk, catalog.catalogList);
router.post('/catalog/:resource', admin, catalog.saveCatalog);
router.patch('/catalog/:resource/:id', admin, catalog.saveCatalog);
router.post('/images/:resource/:id', employee, catalog.allowImage, limit(15, 15 * 60000), catalog.upload, catalog.saveImage);

router.get('/appointments', operations.appointmentList);
router.post('/appointments/availability', appointmentWriter, json(req => bookingAvailability(req.user, req.body)));
router.post('/appointments', appointmentWriter, json(req => writeBooking(req.user, req.body), 201));
router.post('/appointments/walk-ins', desk, json(req => walkIn(req.body), 201));
router.get('/appointments/:id/checkout', customer, bookingPayment.checkout);
router.post('/appointments/:id/checkout', customer, bookingPayment.submitPayment);
router.patch('/appointments/:id/booking-payment', admin, bookingPayment.updatePayment);
router.patch('/appointments/:id/schedule', appointmentWriter, json(req => writeBooking(req.user, req.body, req.params.id)));
router.patch('/appointments/:id/state', json(req => changeState(req.user, req.params.id, req.body.status)));
router.patch('/appointments/:id/barber', desk, json(req => assignBarber(req.params.id, req.body)));
router.post('/appointments/:id/services', desk, json(req => addServices(req.params.id, req.body)));

router.get('/invoices', invoiceReader, operations.invoiceList);
router.get('/invoices/:id', invoiceReader, operations.invoiceDetail);
router.post('/invoices/preview', desk, json(req => previewInvoice(req.body)));
router.post('/invoices', desk, json(req => makeInvoice(req.user, req.body), 201));
router.post('/invoices/:id/pay', desk, json(req => payInvoice(req.user, req.params.id, req.body.method)));
router.post('/invoices/:id/void', desk, json(req => voidInvoice(req.params.id, req.body.reason)));

router.get('/staff', admin, staff.listStaff);
router.post('/staff', admin, staff.saveStaff);
router.patch('/staff/:id', admin, staff.saveStaff);
router.get('/personnel/records/:kind', employee, staff.staffRecordList);
router.post('/personnel/shifts', admin, staff.saveShift);
router.patch('/personnel/shifts/:id', admin, staff.saveShift);
router.delete('/personnel/shifts/:id', admin, staff.deleteShift);
router.post('/personnel/attendance', employee, staff.attendance);
router.post('/personnel/leave', employee, staff.requestLeave);
router.patch('/personnel/leave/:id', admin, staff.decideLeave);
router.get('/personnel/payroll', employee, staff.salaries);
router.put('/personnel/payroll/adjustment', admin, staff.saveAdjustment);

router.get('/stock/movements', admin, operations.movementList);
router.post('/stock/movements', admin, json(req => moveStock(req.user, req.body), 201));
router.get('/cash', admin, operations.cashList);
router.post('/cash', admin, operations.saveCash);
router.post('/cash/:id/void', admin, operations.voidCash);
router.post('/reviews', customer, json(req => makeReview(req.user, req.body), 201));
router.get('/reviews', admin, operations.reviewList);
router.patch('/reviews/:id', admin, operations.moderateReview);
router.get('/settings', admin, operations.shopSettings);
router.put('/settings', admin, operations.saveSettings);
router.get('/reports', admin, operations.dashboard);

export default router;
