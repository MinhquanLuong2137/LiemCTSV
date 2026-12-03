# LiemCTSV — Công cụ tối ưu hóa Điểm Rèn Luyện HUST
### Truy cập link: https://minhquanluong2137.github.io/LiemCTSV/
**LiemCTSV** là ứng dụng web chạy hoàn toàn trên trình duyệt (client-side), hỗ trợ sinh viên Đại học Bách khoa Hà Nội (HUST) tự động đối chiếu toàn bộ hoạt động trên cổng **iCTSV** (`ctsv.hust.edu.vn`) và tìm phương án phân bổ hoạt động vào các tiêu chí để đạt **tổng điểm rèn luyện cao nhất** theo quy định hiện hành (kì 20261).

---

## Hướng dẫn sử dụng

### Cách 1: Sử dụng Dấu trang (Bookmarklet)
![alt text](image.png)
1. Bật thanh dấu trang của trình duyệt bằng tổ hợp phím **`Ctrl + Shift + B`**.
![alt text](image-1.png)
2. Kéo nút màu đỏ **LiemCTSV • Tối ưu ĐRL** trên trang chủ LiemCTSV thả lên thanh dấu trang (hoặc bấm **Copy mã Bookmarklet** và tạo một dấu trang mới với URL là đoạn mã vừa sao chép).
![alt text](image-2.png)
3. Truy cập mục **Chấm điểm** trên `ctsv.hust.edu.vn` và bấm vào dấu trang vừa lưu.
![alt text](image-3.png)
### Cách 2: Chạy nhanh qua Console

Cách này hoạt động ổn định trên mọi trình duyệt (Chrome, Edge, Cốc Cốc, Brave) và không bị chặn bởi chính sách bảo mật.

1. Mở trang web **LiemCTSV** của bạn và bấm nút **Copy lệnh Console (F12)**.
2. Mở cổng [ctsv.hust.edu.vn](https://ctsv.hust.edu.vn), đăng nhập và truy cập mục **Điểm rèn luyện** của học kỳ cần tính.
3. Nhấn phím **`F12`** (hoặc `Ctrl + Shift + J`) để mở bảng điều khiển và chọn thẻ **Console**.
4. Dán lệnh (`Ctrl + V`) vào dòng nhập liệu và nhấn **`Enter`**.
   * *Lưu ý:* Nếu trình duyệt hiện cảnh báo bảo mật chặn dán mã, hãy gõ dòng chữ **`allow pasting`**, nhấn **`Enter`**, sau đó dán lại lệnh (`Ctrl + V`) và nhấn **`Enter`**.
5. Xác nhận **MSSV** và **Học kỳ** (ví dụ: `2026-1`) trên hộp thoại hiện ra.
   * Nếu khung góc trên bên phải yêu cầu bắt phiên trực tiếp, bạn chỉ cần đổi sang một học kỳ khác trên giao diện iCTSV rồi chọn lại đúng học kỳ cần tính.
6. Khi quá trình quét hoàn tất, bấm nút **Mở kết quả LiemCTSV ↗** (hoặc nút **Copy JSON** để dán thủ công vào trang chủ LiemCTSV).

---

## Cấu trúc dự án & Bảo trì

Dự án được tách thành 3 tệp độc lập để dễ dàng nâng cấp khi quy chế điểm rèn luyện thay đổi qua các học kỳ:

```text
LiemCTSV/
├── index.html      # Giao diện hiển thị, bảng chỉ dẫn thao tác và bộ giả lập
├── optimizer.js    # Quy tắc tính điểm trần 3 tầng và thuật toán tối ưu Branch & Bound
├── scraper.js      # Công cụ quét và giải mã dữ liệu từ iCTSV
└── README.md       # Tài liệu hướng dẫn sử dụng
```

* MIT LICENSE
* LiemCTSV - THC ORG - Luong Minh Quan
