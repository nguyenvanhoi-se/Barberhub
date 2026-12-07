# BarberHub

Website quản lý một tiệm cắt tóc, gồm trang đặt lịch cho khách và khu vực vận hành cho quản trị viên, lễ tân, thợ cắt tóc. Yêu cầu nghiệp vụ nằm trong [PROJECT_PLAN.md](PROJECT_PLAN.md).

| Thư mục | Công nghệ |
| --- | --- |
| `frontend/` | React, Vite, Tailwind CSS, React Router, Axios, Recharts, Lucide và Be Vietnam Pro |
| `backend/` | Express, Mongoose, MongoDB Atlas, JWT, bcrypt, Multer và Cloudinary |

## Chạy trên máy

Cần Node.js 22.12 trở lên, npm, một database MongoDB Atlas và tài khoản Cloudinary. Có thể dùng MongoDB replica set cục bộ khi phát triển. Seeder và các nghiệp vụ đặt lịch, tồn kho, thanh toán dùng transaction.

1. Tạo `backend/.env` và `frontend/.env` từ hai file `.env.example`.
2. Trong Atlas, tạo database user có quyền `readWrite` trên database của ứng dụng và cho phép địa chỉ IP máy chạy API. Điền URI có tên database vào `MONGODB_URI`. Mã hóa URL các ký tự đặc biệt trong mật khẩu của database user nếu dùng URI dạng chuỗi.
3. Tạo `JWT_SECRET` ngẫu nhiên từ 32 byte trở lên. Có thể dùng lệnh `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`. Điền ba biến Cloudinary từ tài khoản dùng cho ứng dụng.
4. Giữ `CLIENT_URL=http://localhost:5173` và `VITE_API_URL=http://localhost:5000/api` nếu dùng các cổng mặc định. `CLIENT_URL` nhận danh sách origin phân cách bằng dấu phẩy.

Chạy API trong một terminal:

```sh
cd backend
npm ci
npm run dev
```

Chạy frontend trong terminal khác:

```sh
cd frontend
npm ci
npm run dev
```

Mở [BarberHub cục bộ](http://localhost:5173). Kiểm tra [health check](http://localhost:5000/api/health) trả `200` và `{"status":"ok"}`. Ảnh dịch vụ, sản phẩm, mẫu tóc, hồ sơ nhân viên, logo, banner và QR đặt lịch có thể tải lên trong khu vực quản lý. Hệ thống chấp nhận JPEG, PNG, WebP tối đa 5 MB và giữ URL cùng mã ảnh trong MongoDB.

### Hỗ trợ khi quên mật khẩu

Khách nhập số điện thoại tại **Quên mật khẩu?** và liên hệ tiệm. Quản trị viên mở **Khách hàng → Yêu cầu hỗ trợ mật khẩu**, tìm tài khoản theo số điện thoại và xác minh danh tính trực tiếp trước khi cấp mật khẩu tạm. Nếu nhiều hồ sơ dùng cùng một số, chọn đúng hồ sơ đã xác minh. Giao mật khẩu tạm riêng cho khách, mật khẩu có hiệu lực 30 phút và khách phải đổi ngay sau khi đăng nhập. Khi cấp mật khẩu tạm, các phiên cũ hết hiệu lực. Nhân viên liên hệ quản trị viên để được đặt lại mật khẩu trong mục **Nhân viên**.

### Cài đặt trang chủ và chuyển khoản

- Trong **Mẫu tóc trang chủ**, quản trị viên có thể thêm kiểu tóc, ảnh và thứ tự hiển thị. Mục **Kho và sản phẩm** dùng danh sách hàng bán đang hoạt động cho trang chủ. Combo lấy giá và thành phần từ mục **Dịch vụ và danh mục**.
- Trong **Cài đặt tiệm**, cập nhật địa chỉ, hotline, giờ hoạt động và đường dẫn mạng xã hội. Nhập **Tên ngân hàng**, **Số tài khoản**, **Tên chủ tài khoản** và tải **Mã QR đặt lịch** của đúng tài khoản lên Cloudinary. Mã ngân hàng là trường dùng thêm cho QR hóa đơn tại quầy.
- Sau khi điền đủ các trường và tải mã QR, lịch online của khách có giá trị lớn hơn 0 sẽ yêu cầu chuyển khoản. Lịch cũ, lịch tạo tại quầy và lịch online khi chưa cấu hình QR tiếp tục theo quy trình thanh toán tại tiệm.

## Dữ liệu demo và quản trị viên

Tạo một database demo riêng, trỏ `MONGODB_URI` vào database đó, đặt `NODE_ENV=development` và chọn mật khẩu demo mạnh qua `DEMO_PASSWORD` (tối thiểu 8 ký tự, tối đa 72 byte). Chạy `npm run seed` từ thư mục `backend`. Seeder bổ sung bản ghi theo mã demo, có thể chạy lại và dùng giờ địa phương cho lịch mẫu.

| Vai trò | Email |
| --- | --- |
| Quản trị | `admin@barberhub.example` |
| Lễ tân | `desk@barberhub.example`, `desk2@barberhub.example` |
| Thợ | `barber1@barberhub.example`, `barber2@barberhub.example`, `barber3@barberhub.example` |
| Khách | `customer@barberhub.example`, `customer2@barberhub.example`, `customer3@barberhub.example` |

Các tài khoản demo dùng mật khẩu `DEMO_PASSWORD` tại lần tạo đầu tiên. Dữ liệu gồm ca làm trong 4 tuần tới, mẫu tóc, lịch mẫu, khách trong hàng đợi, lịch của Quang Huy đã hoàn thành để thử lập hóa đơn, hóa đơn đã trả, kho, điểm và mã `BARBERDEMO`. Có thể chạy lại Seeder trên database demo đã có để thêm mẫu tóc. Đánh giá minh họa mặc định được ẩn trên trang khách hàng.

Với database vận hành mới, cung cấp riêng `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` và chạy `npm run create-admin` trong `backend/`. Có thể chạy trên máy quản trị được Atlas cho phép, với `MONGODB_URI` trỏ đúng database cần khởi tạo. Xóa các biến mật khẩu khởi tạo khỏi môi trường sau khi chạy. Sau khi đăng nhập, thiết lập giờ hoạt động, dịch vụ, chuyên môn và ca làm để mở giờ đặt lịch.

## Nghiệp vụ

- Lịch online nhận khung giờ cách nhau 5 phút trong 60 ngày tới. Một hoặc nhiều dịch vụ được cộng thời lượng. Combo dùng thời lượng và đơn giá riêng, yêu cầu thợ có chuyên môn cho mọi dịch vụ thành phần. Khách đổi hoặc hủy trước hạn do tiệm cấu hình. Lễ tân tiếp nhận khách trực tiếp, phân công và theo dõi phục vụ.
- Lịch cần trả trước giữ chỗ tối đa 15 phút hoặc tới giờ hẹn nếu giờ hẹn gần hơn. Khi khách báo đã chuyển, lịch được giữ trong lúc quản trị viên đối soát sao kê. Dùng bộ lọc **Thanh toán đặt lịch → Chờ xác nhận** trong **Lịch hẹn** để xác nhận hoặc từ chối, rồi cập nhật trạng thái lịch. Quản trị viên có thể ghi nhận việc hoàn tiền đã thực hiện qua ngân hàng cho lịch chưa phục vụ. Lịch đang đối soát hoặc đã trả tiền chỉ đổi được ngày, giờ và thợ.
- Từ lịch đã hoàn thành, lập hóa đơn dịch vụ và thêm sản phẩm bán nếu có. Máy chủ cấn trừ tiền đặt lịch đã xác nhận, tính phần còn phải thu và ghi nhận kho, điểm cùng hoa hồng khi chốt hóa đơn. Mức giảm chỉ áp dụng trong phần tiền còn có thể giảm. Hóa đơn tại quầy vẫn hỗ trợ tiền mặt và QR Quick Link VietQR. [Tài liệu VietQR](https://www.vietqr.io/qr-dong)
- Doanh thu dùng giá trị hóa đơn sau giảm trừ. Dòng tiền thuần tính tiền đặt lịch ở thời điểm thực thu, khoản hoàn và phần cấn trừ trên hóa đơn để tránh tính hai lần. Ghi nhận nhập hàng là biến động kho. Nếu đã trả tiền nhà cung cấp, ghi khoản chi tương ứng trong Thu chi.
- Lương tháng gồm lương cơ bản, phụ cấp, điều chỉnh theo tháng và hoa hồng từ hóa đơn đã trả. Hoa hồng tính trên phần doanh thu dịch vụ sau phân bổ giảm trừ, tính theo tỷ lệ của thợ lúc xác nhận thanh toán. Dữ liệu chấm công phục vụ đối chiếu ca và số giờ.
- Giờ đặt lịch và báo cáo sử dụng `Asia/Ho_Chi_Minh`. Các thời điểm được lưu dưới dạng UTC.

## Kiểm thử

```sh
cd backend
npm test
```

Kiểm thử nghiệp vụ thuần chạy mặc định. Để chạy thêm kiểm thử API qua HTTP, đặt `MONGODB_TEST_URI` trỏ đến replica set kiểm thử rồi chạy lại `npm test`. Bộ kiểm thử tạo database có tên ngẫu nhiên dạng `barberhub_test_...`, dùng Seeder hai lần, thực hiện các yêu cầu HTTP và dọn database do lần kiểm thử tạo. Dùng cụm kiểm thử hoặc replica set cục bộ với tài khoản có quyền tạo và dọn database thử nghiệm. Chạy `npm run build` trong `frontend/` để kiểm tra bản production.

Một lượt demo có thể bắt đầu bằng khách đăng ký và tạo lịch. Lễ tân xác nhận, tiếp nhận và phân công. Thợ bắt đầu rồi hoàn thành dịch vụ trong ca. Lễ tân lập hóa đơn, thêm sản phẩm, áp dụng ưu đãi, in và xác nhận thanh toán. Khách kiểm tra hóa đơn và điểm. Quản trị viên kiểm tra báo cáo, kho, ca làm và lương. Ngoài giờ mở cửa, dùng lịch đã hoàn thành của Quang Huy để thử lập hóa đơn.

## Tự triển khai trên Render

Đưa mã nguồn lên GitHub, gồm `package.json` ở gốc và hai `package-lock.json`. Trong Render, tạo một **Web Service** từ repo. Dịch vụ này vừa phục vụ frontend React, vừa phục vụ API qua `/api` trên cùng tên miền. [Render Web Services](https://render.com/docs/web-services)

| Thiết lập | Giá trị |
| --- | --- |
| Runtime | Node |
| Branch | `main` |
| Root Directory | Để trống (thư mục gốc repo) |
| Build Command | `npm run build` |
| Start Command | `npm start` |
| Health Check Path | `/api/health` |

- Trong **Environment**, đặt `NODE_ENV=production`, `MONGODB_URI`, `JWT_SECRET` và các biến Cloudinary. `JWT_EXPIRES_IN` mặc định là `1d`. Dịch vụ dùng `PORT` và URL do Render cung cấp. `CLIENT_URL` là tùy chọn khi dùng tên miền riêng hoặc cần cho phép origin bổ sung. [Biến mặc định của Render](https://render.com/docs/environment-variables)
- Thêm dải IP outbound của Web Service vào **Atlas → Network Access**. Giữ `MONGODB_URI` trỏ tới đúng database đã tạo tài khoản admin. Tách database demo khỏi database vận hành. [Dải IP outbound của Render](https://render.com/docs/outbound-ip-addresses)
- Mở URL Web Service để vào giao diện. Kiểm tra `/api/health` trả về `{"status":"ok"}` và tải lại trực tiếp `/dang-nhap`. Express có sẵn đường dẫn dự phòng cho React Router. Bản build Render gọi API qua đường dẫn tương đối `/api`.

Bạn có thể thử bản gộp trên máy bằng `npm run build` rồi `npm start` từ thư mục gốc. Lệnh start đọc `backend/.env` và phục vụ giao diện tại cổng backend, mặc định là `5000`.

Ảnh mẫu minh họa theo giấy phép Unsplash. Logo, banner và ảnh mẫu tóc có thể được thay bằng ảnh do quản trị viên tải lên. [André Reis](https://unsplash.com/photos/a-man-getting-a-haircut-at-a-barber-shop-z0Cyh9nGLFY) · [Langanis Studio](https://unsplash.com/photos/textured-fade-haircut-on-person-nahzpyAy-hw) · [Chris Knight](https://unsplash.com/photos/person-trimming-mans-hair-vI3m5UnZ0aQ) · [César Badilla Miranda](https://unsplash.com/photos/a-man-getting-his-hair-cut-at-a-barber-shop-t34TLxxmwws)
