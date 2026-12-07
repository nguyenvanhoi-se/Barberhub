import jwt from 'jsonwebtoken';
import { rateLimit } from 'express-rate-limit';
import { User } from '../models/index.js';
import { check } from '../utils/rules.js';

export const limit = (max, windowMs) => rateLimit({
  limit: max, windowMs, standardHeaders: 'draft-8', legacyHeaders: false,
  message: { message: 'Bạn thao tác quá nhiều lần. Vui lòng thử lại sau.' }
});

export function sign(user) {
  return jwt.sign({ version: user.tokenVersion }, process.env.JWT_SECRET, {
    subject: String(user._id), issuer: 'barberhub', algorithm: 'HS256',
    expiresIn: process.env.JWT_EXPIRES_IN || '1d'
  });
}

export async function authenticate(req, _res, next) {
  const header = req.get('authorization') ?? '';
  let claims;
  try {
    claims = jwt.verify(header.startsWith('Bearer ') ? header.slice(7) : '', process.env.JWT_SECRET,
      { algorithms: ['HS256'], issuer: 'barberhub' });
  } catch {
    check(false, 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.', 401);
  }
  const user = await User.findById(claims.sub);
  check(user?.active && user.tokenVersion === claims.version, 'Phiên đăng nhập không còn hiệu lực.', 401);
  check(!user.temporaryPasswordExpiresAt || user.temporaryPasswordExpiresAt > new Date(),
    'Mật khẩu tạm đã hết hạn. Vui lòng liên hệ cửa hàng.', 401);
  req.user = user;
  next();
}

export function requirePermanentPassword(req, _res, next) {
  check(!req.user.temporaryPasswordExpiresAt, 'Hãy đổi mật khẩu tạm để tiếp tục.', 403);
  next();
}

export const allow = (...roles) => (req, _res, next) => {
  check(roles.includes(req.user.role), 'Bạn không có quyền thực hiện thao tác này.', 403);
  next();
};

export const desk = allow('admin', 'receptionist');
export const admin = allow('admin');

export function errors(error, _req, res, _next) {
  if (error.code === 11000) return res.status(409).json({ message: 'Dữ liệu đã tồn tại hoặc vừa được người khác sử dụng.' });
  if (error.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ message: 'Ảnh không được vượt quá 5 MB.' });
  if (error.name === 'MulterError' || error.name === 'ValidationError' || error.name === 'CastError') {
    return res.status(400).json({ message: 'Dữ liệu gửi lên không hợp lệ.' });
  }
  if (error.status >= 400 && error.status < 500) {
    const message = error.name === 'SyntaxError' ? 'Nội dung yêu cầu không hợp lệ.' : error.message;
    return res.status(error.status).json({ message });
  }
  if (error.status === 502 || error.status === 503) return res.status(error.status).json({ message: error.message });
  console.error('Lỗi xử lý yêu cầu:', error.name, error.code ?? '');
  return res.status(500).json({ message: 'Hệ thống gặp sự cố. Vui lòng thử lại.' });
}
