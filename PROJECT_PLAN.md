# BARBERHUB — KẾ HOẠCH PHÁT TRIỂN WEBSITE QUẢN LÝ TIỆM CẮT TÓC

## 1. Tổng quan

- **Tên dự án:** BarberHub.
- **Đề tài:** Xây dựng website quản lý tiệm cắt tóc.
- **Quy mô:** Đồ án môn học, quản lý một tiệm cắt tóc thông thường.
- **Mục tiêu:** Xây dựng website đầy đủ chức năng cho khách hàng và quản lý nội bộ, có giao diện đẹp, hiện đại, dễ sử dụng và tạo cảm giác uy tín.
- **Ngôn ngữ giao diện:** Tiếng Việt.
- **Định hướng:** Kiến trúc đơn giản, chức năng hoạt động thực tế, dễ bảo trì, dễ demo. Không chia quá nhiều phân hệ, không tạo tài liệu hoặc lớp xử lý dư thừa.
- **Triển khai:** Người thực hiện đồ án tự đưa mã nguồn lên GitHub và triển khai Frontend, Backend trên Render sau khi hoàn thành.

## 2. Công nghệ sử dụng

| Thành phần | Công nghệ |
|---|---|
| Frontend | ReactJS + Vite, JavaScript |
| Backend | Node.js + Express |
| Database | MongoDB Atlas |
| ODM | Mongoose |
| Lưu trữ hình ảnh | Cloudinary |
| Upload ảnh | Multer + Cloudinary SDK |
| CSS | Tailwind CSS |
| Điều hướng | React Router |
| Gọi API | Axios |
| Xác thực | JWT + bcrypt |
| Biểu đồ | Recharts |
| Icon | Lucide React |
| Font chữ | Be Vietnam Pro |
| Quản lý mã nguồn | Git, GitHub |
| Triển khai Frontend | Render Static Site |
| Triển khai Backend | Render Web Service |
| Công cụ phát triển | VS Code, Codex, Postman, MongoDB Compass (nếu cần) |

Không sử dụng Cloudinary để lưu dữ liệu nghiệp vụ; không lưu ảnh Binary hoặc Base64 trong MongoDB. Không bổ sung công nghệ khác nếu không có nhu cầu thực tế.

## 3. Chức năng theo vai trò

### 3.1. Khách hàng (`customer`)

- [ ] Đăng ký, đăng nhập, đăng xuất; xem và cập nhật hồ sơ, đổi mật khẩu.
- [ ] Xem trang chủ, thông tin tiệm, giờ mở cửa, địa chỉ và liên hệ.
- [ ] Xem danh mục dịch vụ, bảng giá, thời lượng, combo và hình ảnh.
- [ ] Xem đội ngũ thợ cắt tóc, thông tin và chuyên môn.
- [ ] Đặt lịch: chọn một hoặc nhiều dịch vụ, chọn thợ hoặc thợ bất kỳ, chọn ngày và giờ còn trống.
- [ ] Xem lịch hẹn cá nhân, theo dõi trạng thái, đổi hoặc hủy lịch theo quy định.
- [ ] Xem lịch sử sử dụng dịch vụ và hóa đơn cá nhân.
- [ ] Xem điểm tích lũy, hạng thành viên và ưu đãi.
- [ ] Đánh giá dịch vụ và thợ sau khi sử dụng dịch vụ.

### 3.2. Quản trị viên (`admin`)

- [ ] Dashboard: doanh thu, lịch hẹn, khách đang chờ, tình trạng phục vụ và biểu đồ.
- [ ] Quản lý lịch hẹn, xác nhận, đổi, hủy lịch và khách không đến.
- [ ] Tiếp nhận khách trực tiếp, quản lý hàng đợi, phân công thợ và theo dõi phục vụ.
- [ ] Quản lý danh mục, dịch vụ, combo, giá, thời lượng, hình ảnh và trạng thái cung cấp.
- [ ] Quản lý nhân viên, tài khoản, vai trò, chuyên môn và trạng thái làm việc.
- [ ] Quản lý khách hàng, hồ sơ, ghi chú, lịch sử và điểm thành viên.
- [ ] Quản lý ca làm việc, phân ca, chấm công và nghỉ phép ở mức cơ bản.
- [ ] Quản lý lương cơ bản, hoa hồng, thưởng và phụ cấp; tổng hợp lương theo tháng.
- [ ] Quản lý sản phẩm, vật tư, tồn kho, nhập/xuất kho, kiểm kê và cảnh báo tồn thấp.
- [ ] Quản lý nhà cung cấp và lịch sử nhập hàng.
- [ ] Bán hàng, lập hóa đơn dịch vụ và sản phẩm, giảm giá, tiền tip nếu có, in hóa đơn.
- [ ] Ghi nhận thanh toán tiền mặt hoặc chuyển khoản; hỗ trợ QR chuyển khoản và xác nhận thủ công.
- [ ] Quản lý mã khuyến mãi, thời gian áp dụng, giới hạn sử dụng, tích điểm và hạng thành viên.
- [ ] Quản lý thu chi, phân loại chi phí và theo dõi dòng tiền.
- [ ] Quản lý đánh giá, phản hồi và ẩn nội dung không phù hợp.
- [ ] Thống kê doanh thu theo thời gian, dịch vụ, sản phẩm và nhân viên; báo cáo kho, thu chi.
- [ ] Cài đặt tên tiệm, logo, banner, giờ hoạt động, ngày nghỉ, liên hệ và tài khoản ngân hàng.

### 3.3. Nhân viên lễ tân (`receptionist`)

- [ ] Đăng nhập, quản lý hồ sơ, đổi mật khẩu.
- [ ] Tiếp nhận khách đặt lịch và khách đến trực tiếp; tra cứu hoặc tạo hồ sơ khách.
- [ ] Xác nhận, đổi, hủy lịch hẹn; kiểm tra giờ trống.
- [ ] Quản lý hàng đợi, phân công thợ, cập nhật trạng thái phục vụ.
- [ ] Thêm dịch vụ phát sinh, bán sản phẩm, lập và in hóa đơn.
- [ ] Áp dụng ưu đãi hợp lệ và ghi nhận thanh toán tiền mặt/chuyển khoản.
- [ ] Xem lịch làm việc, chấm công và thông tin lương cá nhân.

### 3.4. Thợ cắt tóc (`barber`)

- [ ] Đăng nhập, quản lý hồ sơ, đổi mật khẩu.
- [ ] Xem lịch hẹn được phân công và lịch làm việc cá nhân.
- [ ] Cập nhật trạng thái bắt đầu và hoàn thành phục vụ.
- [ ] Chấm công và theo dõi lương, hoa hồng cá nhân.

Các vai trò có thể sử dụng chung layout và component; chỉ hiển thị chức năng phù hợp quyền hạn. Backend phải kiểm tra quyền độc lập với giao diện. Khách hàng chỉ được truy cập dữ liệu cá nhân; thợ chỉ được truy cập lịch và thông tin cá nhân được phép.

## 4. Quy trình nghiệp vụ chính

### 4.1. Đặt lịch và phục vụ

```mermaid
flowchart TD
    A[Khách đặt lịch online] --> B[Chọn dịch vụ, thợ và giờ]
    B --> C[Kiểm tra khung giờ và chuyên môn]
    C --> D[Chờ xác nhận]
    D --> E[Đã xác nhận]
    E --> F[Khách đến tiệm]
    G[Khách đến trực tiếp] --> H[Tiếp nhận và xếp hàng nếu cần]
    H --> F
    F --> I[Phân công thợ phù hợp]
    I --> J[Đang phục vụ]
    J --> K[Hoàn thành dịch vụ]
    K --> L[Lập hóa đơn và thanh toán]
    L --> M[Cập nhật doanh thu, kho, điểm và hoa hồng]
```

Trạng thái lịch hẹn đề xuất: chờ xác nhận, đã xác nhận, khách đã đến, đang phục vụ, hoàn thành, đã hủy, không đến. Trạng thái thanh toán quản lý riêng trên hóa đơn để tránh nhầm lẫn giữa hoàn thành dịch vụ và đã nhận tiền. Chỉ cho phép chuyển trạng thái hợp lệ.

### 4.2. Thanh toán và bán hàng

- Hóa đơn có thể chứa dịch vụ, sản phẩm hoặc cả hai; hỗ trợ hóa đơn bán sản phẩm không cần lịch hẹn.
- Backend tính tổng tiền từ đơn giá, số lượng, giảm giá hợp lệ, điểm sử dụng và tiền tip nếu có.
- Lưu tên và giá tại thời điểm lập hóa đơn để thay đổi giá về sau không ảnh hưởng lịch sử.
- Nhân viên xác nhận đã nhận tiền mặt hoặc chuyển khoản; QR không đồng nghĩa với đã thanh toán.
- Khi thanh toán thành công, cập nhật hóa đơn, tồn kho sản phẩm, điểm thành viên, hoa hồng và số liệu doanh thu liên quan đúng một lần.
- Hóa đơn đã thanh toán không được sửa/xóa tùy ý. Điều chỉnh hoặc hủy giao dịch nếu hỗ trợ phải có quyền, lý do và đối soát dữ liệu liên quan.

### 4.3. Kho và nhân sự

- Nhập kho từ nhà cung cấp; xuất kho khi bán hàng hoặc sử dụng vật tư; lưu lịch sử biến động.
- Phân biệt hàng bán và vật tư tiêu hao; không cần tự động định lượng vật tư cho từng dịch vụ ở phiên bản đồ án.
- Phân ca, chấm công và tổng hợp lương/hoa hồng theo kỳ. Ca làm việc phải được dùng khi xác định giờ đặt lịch còn trống.
- Thu chi và báo cáo lấy từ dữ liệu thật; không ghi nhận trùng doanh thu hoặc khoản chi. Dòng tiền thuần không mặc định là lợi nhuận kế toán.

## 5. Kiến trúc hệ thống và hình ảnh

```mermaid
flowchart TD
    U[Người dùng] --> FE[ReactJS - Render Static Site]
    FE <-->|HTTPS / REST API / JSON| BE[Node.js + Express - Render Web Service]
    BE <-->|Mongoose| DB[(MongoDB Atlas)]
    BE <-->|Upload / quản lý ảnh| CL[Cloudinary]
    CL -->|URL hình ảnh| FE
```

Frontend hiển thị giao diện và gọi API. Backend xử lý xác thực, phân quyền, validation, nghiệp vụ và kết nối database. MongoDB Atlas lưu dữ liệu nghiệp vụ, Cloudinary lưu file hình ảnh.

Quy trình ảnh: Frontend gửi file qua API; Backend kiểm tra quyền, dung lượng và định dạng thực tế, rồi upload lên Cloudinary; lưu `secure_url` và `public_id` vào MongoDB; Frontend hiển thị URL ảnh. Khi thay ảnh, chỉ dọn ảnh cũ sau khi cập nhật dữ liệu thành công và chắc chắn ảnh không còn được tham chiếu. Xử lý lỗi upload và cập nhật để hạn chế ảnh mồ côi.

Đề xuất giới hạn file ảnh 5 MB, chỉ nhận JPEG/PNG/WebP, tối ưu kích thước ảnh hiển thị. Không lưu ảnh lâu dài trên ổ đĩa Render và không công khai Cloudinary API Secret.

## 6. Giao diện UI/UX

**Phong cách:** Đơn giản, hiện đại, đẹp, chuyên nghiệp, uy tín và dễ thao tác.

| Thành phần | Định hướng |
|---|---|
| Màu chính | Đen than `#18181B` |
| Màu nhấn | Vàng đồng `#B08D57` |
| Nền phụ | Trắng kem `#FAF9F6` |
| Nền chính | Trắng `#FFFFFF` |
| Chữ phụ | Xám `#71717A` |
| Font | Be Vietnam Pro |
| Icon | Lucide React |
| Bố cục | Rõ ràng, khoảng cách đồng nhất, bo góc vừa phải |
| Thiết bị | Responsive trên máy tính, tablet, điện thoại |

- Website khách hàng: header đơn giản, ảnh thương hiệu, dịch vụ và bảng giá, đội ngũ, nút đặt lịch nổi bật, thông tin liên hệ. Không thêm khẩu hiệu, thông số hoặc đánh giá giả để tạo uy tín.
- Website quản lý: sidebar có thể thu gọn, header thống nhất, dashboard và bảng dữ liệu rõ ràng; nhóm menu liên quan như vận hành, nhân sự, kho, tài chính để tránh rối.
- Lễ tân ưu tiên thao tác nhanh ở màn hình lịch hẹn, phục vụ và thanh toán. Thợ ưu tiên lịch cá nhân và nút cập nhật tiến độ.
- Dùng component chung cho nút, form, bảng, modal xác nhận, bộ lọc và trạng thái. Hạn chế gradient, hiệu ứng, đổ bóng và văn bản trang trí. Bảo đảm độ tương phản, nhãn form và trạng thái focus dễ thấy.
- Có trạng thái loading, empty, error và success; thông báo dễ hiểu; xác nhận trước khi xóa hoặc thực hiện thao tác quan trọng.
- Toàn bộ nội dung giao diện, thông báo và lỗi hiển thị bằng tiếng Việt. Tên biến, hàm, file và API dùng tiếng Anh.
- Tiền tệ VNĐ, ngày `dd/MM/yyyy`, giờ 24h, múi giờ `Asia/Ho_Chi_Minh`. Lưu thời điểm dưới dạng UTC và chuyển đổi khi hiển thị hoặc lọc theo ngày địa phương.

## 7. Cấu trúc thư mục

Tổ chức gọn gàng; chỉ tạo thư mục hoặc file khi thực sự sử dụng. Không cần microservices, monorepo tooling phức tạp hoặc nhiều lớp trừu tượng.

```text
BarberHub/
├── frontend/
│   ├── public/
│   ├── src/
│   │   ├── assets/
│   │   ├── components/
│   │   ├── layouts/
│   │   ├── pages/
│   │   ├── routes/
│   │   ├── services/
│   │   ├── contexts/
│   │   ├── utils/
│   │   ├── App.jsx
│   │   └── main.jsx
│   ├── .env.example
│   └── package.json
├── backend/
│   ├── config/
│   ├── models/
│   ├── controllers/
│   ├── routes/
│   ├── middlewares/
│   ├── services/
│   ├── utils/
│   ├── seeders/
│   ├── server.js
│   ├── .env.example
│   └── package.json
├── PROJECT_PLAN.md
├── README.md
└── .gitignore
```

### Dữ liệu MongoDB

Không ép buộc số lượng collection. Thiết kế model theo chức năng thực tế, có thể nhóm dữ liệu nhỏ bằng Embedded Document và tham chiếu bằng ObjectId khi phù hợp. Các nhóm dữ liệu chính gồm tài khoản, khách hàng, nhân viên, dịch vụ, lịch hẹn, ca làm, chấm công, lương, sản phẩm, nhà cung cấp, biến động kho, hóa đơn, thanh toán, khuyến mãi, điểm thành viên, thu chi, đánh giá và cài đặt. Dùng index cho trường tra cứu và ràng buộc duy nhất cần thiết.

## 8. Quy tắc bắt buộc khi lập trình

1. Tất cả chức năng đã nêu phải kết nối API và dữ liệu thật; không tạo nút giả, màn hình giả hoặc dùng hardcode thay database.
2. Không đặt lịch trong quá khứ, ngoài giờ mở cửa, ngoài ca làm hoặc trùng thời gian của cùng một thợ. Tính giờ kết thúc từ tổng thời lượng dịch vụ. Chống đặt trùng cả khi nhiều yêu cầu đến đồng thời (ví dụ dùng slot có unique index kết hợp transaction hoặc cơ chế khóa tương đương; không chỉ kiểm tra rồi ghi độc lập).
3. Thợ được phân công phải có chuyên môn phù hợp. Đổi/hủy lịch phải cập nhật việc giữ chỗ tương ứng.
4. Không bán hoặc xuất kho vượt tồn; chống trừ tồn hai lần. Thanh toán, cập nhật kho, điểm và các bản ghi liên quan cần nhất quán khi có lỗi hoặc request lặp; sử dụng transaction/idempotency khi cần.
5. Backend tự tính và kiểm tra giá, khuyến mãi, điểm, hóa đơn; không tin tổng tiền từ Frontend. Chỉ tính doanh thu và hoa hồng trên giao dịch đủ điều kiện, đã thanh toán.
6. Khuyến mãi phải còn hiệu lực và đáp ứng điều kiện. Không dùng quá số điểm đang có. Chỉ khách đã sử dụng dịch vụ mới được đánh giá.
7. Bảo toàn lịch sử hóa đơn và giao dịch. Với dữ liệu đã được tham chiếu, ưu tiên ngừng hoạt động thay vì xóa vĩnh viễn.
8. Xác thực và phân quyền tại Backend; kiểm tra quyền sở hữu bản ghi. Mật khẩu phải hash bằng bcrypt; JWT có thời hạn. Không cho người dùng tự gán quyền Admin khi đăng ký.
9. Kiểm tra dữ liệu đầu vào, xử lý lỗi tập trung, giới hạn request nhạy cảm (đăng nhập, upload); CORS chỉ cho phép origin được cấu hình. Không lộ stack trace hoặc thông tin nhạy cảm trên production.
10. Có tìm kiếm, lọc và phân trang ở danh sách cần thiết. Tìm kiếm tên tiếng Việt không phân biệt hoa thường; ưu tiên hỗ trợ không dấu nếu phù hợp.
11. Có `.env.example`, `.gitignore`, README và script seed. Không commit `.env`, mật khẩu, MongoDB URI, JWT Secret, Cloudinary Secret hoặc `node_modules`.
12. Giữ mã nguồn dễ đọc; tách route, controller, model và nghiệp vụ phức tạp khi cần. Tái sử dụng component, không nhân bản giao diện hoặc tự ý thay đổi công nghệ đã chốt.

## 9. Các bước thực hiện

### Bước 1 — Khởi tạo dự án

- [ ] Khởi tạo ReactJS + Vite và Node.js + Express.
- [ ] Cài thư viện cần thiết; cấu hình MongoDB Atlas, Cloudinary, biến môi trường.
- [ ] Tạo cấu trúc thư mục, kết nối database, middleware và API kiểm tra hoạt động.

### Bước 2 — Xây dựng Backend

- [ ] Tạo models, routes, controllers, middleware xác thực/phân quyền và API nghiệp vụ.
- [ ] Hoàn thiện tài khoản, dịch vụ, khách hàng, nhân viên và ca làm việc.
- [ ] Hoàn thiện đặt lịch, tiếp nhận khách trực tiếp, hàng đợi và phục vụ.
- [ ] Hoàn thiện bán hàng, thanh toán, hóa đơn, kho, nhà cung cấp.
- [ ] Hoàn thiện lương, chấm công, thu chi, khuyến mãi, điểm, đánh giá, báo cáo và cài đặt.
- [ ] Kiểm thử API, validation, phân quyền và các trường hợp nghiệp vụ lỗi.

### Bước 3 — Xây dựng Frontend

- [ ] Tạo layout, design system, component chung và điều hướng theo vai trò.
- [ ] Xây dựng website khách hàng và quy trình đặt lịch.
- [ ] Xây dựng màn hình Admin, lễ tân và thợ cắt tóc theo quyền.
- [ ] Hoàn thiện biểu đồ, form, tìm kiếm, lọc, phân trang, thông báo và responsive.

### Bước 4 — Tích hợp hệ thống

- [ ] Kết nối toàn bộ giao diện với API, MongoDB Atlas và hình ảnh Cloudinary.
- [ ] Kiểm tra luồng nghiệp vụ từ đặt lịch/tiếp nhận đến thanh toán và thống kê.
- [ ] Xử lý lỗi mạng, lỗi dữ liệu, token hết hạn và truy cập trái quyền.

### Bước 5 — Hoàn thiện

- [ ] Tạo Seeder dữ liệu demo; kiểm thử nghiệp vụ và sửa lỗi.
- [ ] Kiểm tra UI/UX, nội dung tiếng Việt và responsive.
- [ ] Kiểm tra build Frontend, chạy Backend, hoàn thiện README và `.env.example`.
- [ ] Loại bỏ mã thừa, dữ liệu giả trong giao diện và thông tin bí mật.

### Bước 6 — Triển khai (người dùng tự thực hiện)

- [ ] Đẩy mã nguồn lên GitHub.
- [ ] Tạo Backend Web Service và Frontend Static Site trên Render.
- [ ] Cấu hình biến môi trường, MongoDB Atlas và Cloudinary.
- [ ] Kiểm tra API, định tuyến, ảnh, HTTPS và toàn bộ quy trình demo trên website đã triển khai.

## 10. Chuẩn bị triển khai Render

Không yêu cầu Codex trực tiếp đăng ký tài khoản, tạo dịch vụ hoặc triển khai thay người dùng. Chỉ chuẩn bị mã nguồn sẵn sàng triển khai và hướng dẫn ngắn gọn trong README.

### Backend

- Root directory: `backend`.
- Cài dependencies bằng `npm ci` nếu có lockfile; start command dự kiến `npm start`.
- Server lắng nghe `process.env.PORT`, bind `0.0.0.0` khi triển khai.
- Có API health check, xử lý CORS và cấu hình môi trường production.

`.env.example` dự kiến (chỉ chứa giá trị mẫu):

```dotenv
PORT=5000
MONGODB_URI=
JWT_SECRET=
JWT_EXPIRES_IN=1d
CLIENT_URL=http://localhost:5173
CLOUDINARY_CLOUD_NAME=
CLOUDINARY_API_KEY=
CLOUDINARY_API_SECRET=
NODE_ENV=development
```

### Frontend

- Root directory: `frontend`.
- Build command dự kiến: `npm ci && npm run build` (cần lockfile).
- Publish directory: `dist`.
- Cấu hình rewrite `/*` về `/index.html` cho React Router.
- Cấu hình `VITE_API_URL` trỏ tới API Backend đã triển khai; biến `VITE_*` là công khai, không chứa secret.

```dotenv
VITE_API_URL=http://localhost:5000/api
```

### Database và ảnh

- Cấu hình database user với quyền cần thiết và network access phù hợp cho Backend trên Render; không đưa URI vào Frontend.
- Cấu hình thông tin Cloudinary ở Backend. Không phụ thuộc vào ổ đĩa cục bộ để lưu ảnh lâu dài.
- Tách dữ liệu demo khỏi dữ liệu thật nếu đưa vào sử dụng. Không chạy seed tự động mỗi lần deploy.

Các lệnh, tên biến và thiết lập trên là cấu hình dự kiến; README phải phản ánh chính xác mã nguồn cuối cùng. Hạn mức và chính sách gói dịch vụ được kiểm tra khi người dùng tự triển khai.

## 11. Dữ liệu mẫu và kiểm thử

Seeder chạy bằng lệnh riêng, chẳng hạn `npm run seed`, tạo dữ liệu giả lập liên kết hợp lý: 1 Admin, 1–2 lễ tân, 3–5 thợ, khách hàng, danh mục, dịch vụ, sản phẩm, nhà cung cấp, ca làm, lịch hẹn, hóa đơn, khuyến mãi và đánh giá. Số lượng linh hoạt, đủ để demo đầy đủ chức năng và dashboard. Dữ liệu mẫu có ảnh hợp lệ hoặc ảnh mặc định phù hợp; không sử dụng thông tin cá nhân thật.

Seeder không tự ý xóa hoặc ghi đè dữ liệu người dùng, không chứa mật khẩu thật trong repository, không tự động chạy trên production. Cung cấp cách tạo tài khoản demo an toàn qua cấu hình môi trường hoặc hướng dẫn trong README.

Checklist kiểm thử tối thiểu:

- [ ] Đăng ký/đăng nhập và quyền truy cập của cả bốn vai trò.
- [ ] Thêm/sửa/ngừng hoạt động, tìm kiếm, lọc và upload ảnh.
- [ ] Đặt lịch hợp lệ, trùng lịch (kể cả đồng thời), ngoài ca; đổi/hủy lịch.
- [ ] Khách đến trực tiếp, hàng đợi, phục vụ và hóa đơn.
- [ ] Bán sản phẩm, thanh toán, giảm giá, tích điểm và kiểm tra tồn kho; request thanh toán lặp.
- [ ] Chấm công, tính lương/hoa hồng, thu chi, số liệu báo cáo.
- [ ] Validation, lỗi API, truy cập trái quyền và không lộ secret.
- [ ] Responsive, build Frontend và kiểm tra luồng tích hợp trên môi trường cấu hình thật.

## 12. Kết quả bàn giao và giới hạn phạm vi

- [ ] Frontend hoàn chỉnh, giao diện tiếng Việt, hoạt động với Backend thật.
- [ ] Backend hoàn chỉnh API, models, nghiệp vụ và phân quyền.
- [ ] MongoDB Atlas lưu dữ liệu; Cloudinary lưu hình ảnh.
- [ ] Seeder tự động tạo dữ liệu demo.
- [ ] README hướng dẫn cài đặt, cấu hình, chạy, seed và triển khai.
- [ ] `.env.example` cho cả Frontend và Backend; mã nguồn sẵn sàng đưa lên GitHub/Render.
- [ ] Kiểm thử các chức năng và ghi rõ vấn đề chưa giải quyết, nếu có.

Không triển khai nhiều chi nhánh, ứng dụng di động riêng, AI tư vấn kiểu tóc, cổng thanh toán tự động, hóa đơn điện tử thuế, kế toán chuyên sâu hoặc microservices. Không cần tạo thêm hàng loạt tài liệu, biểu đồ thiết kế hay quy trình doanh nghiệp. Chưa ấn định thời hạn vì người dùng chưa cung cấp hạn nộp.

## 13. Hướng dẫn dành cho Codex

Sử dụng file này làm yêu cầu tổng quát của dự án. Đọc mã nguồn hiện có trước khi tạo hoặc sửa file. Phát triển đầy đủ Frontend và Backend bằng các công nghệ đã thống nhất; ưu tiên nghiệp vụ cốt lõi và hoàn thành từng luồng đầu-cuối. Không tự ý cắt chức năng, đổi stack, tạo kiến trúc phức tạp hoặc chỉ xây dựng giao diện minh họa. Nếu phát hiện yêu cầu mâu thuẫn hoặc cần quyết định nghiệp vụ quan trọng, nêu rõ trước khi thay đổi phạm vi. Các chi tiết như tên collection, API, cách nhóm menu và số lượng dữ liệu demo có thể lựa chọn hợp lý theo thực tế.

Sau mỗi phần, kiểm tra tích hợp và sửa lỗi. Cuối cùng, chạy các kiểm thử/build có thể thực hiện trong môi trường hiện tại; báo cáo trung thực phần đã kiểm tra và phần chưa kiểm tra do thiếu cấu hình hoặc quyền truy cập. Không tự triển khai Render, không ghi secret vào mã nguồn. Bàn giao dự án có thể chạy với hướng dẫn rõ ràng để người dùng tự cấu hình và triển khai.

**Nguyên tắc xuyên suốt: Đơn giản về kiến trúc — đầy đủ về chức năng — chỉn chu về giao diện.**
