import { useState } from 'react';
import { KeyRound } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Field, Form, Notice } from '../components/UI.jsx';
import { api } from '../services/api.js';

export function Recovery({ catalog }) {
  const [message, setMessage] = useState('');
  const hotline = catalog.data?.shop.phone;
  return <section className="container public-section auth-wrap"><div className="panel auth-card">
    <div className="service-icon auth-icon"><KeyRound size={23} /></div>
    <h1>Quên mật khẩu?</h1>
    <p>Nhập số điện thoại đã đăng ký. Cửa hàng sẽ xác minh chủ tài khoản và hỗ trợ cấp mật khẩu tạm.</p>
    {message ? <Notice kind="success">{message}</Notice> : <Form label="Gửi yêu cầu" onSave={async form => {
      const result = await api.post('/auth/password-help', { phone: form.get('phone') });
      setMessage(result.message);
    }}><Field label="Số điện thoại" type="tel" name="phone" autoComplete="tel" maxLength={25} required /></Form>}
    {hotline && <a className="text-link" href={`tel:${hotline.replace(/[^+\d]/g, '')}`}>Gọi cửa hàng {hotline}</a>}
    {!hotline && <Link className="text-link" to="/lien-he">Thông tin liên hệ cửa hàng</Link>}
    <Link className="text-link" to="/dang-nhap">Quay lại đăng nhập</Link>
  </div></section>;
}

