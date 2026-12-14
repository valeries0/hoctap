# Kiến trúc

React SPA → Vite proxy /api và /uploads → Express → services → Prisma → PostgreSQL. Hiện chỉ có GET /api/health và GET /api/health/db. Proxy /uploads dành cho tính năng sau này.

## Dữ liệu và quan hệ
| Model | Trường, kiểu | Quan hệ, cách xóa | Unique, index | Dữ liệu riêng |
|---|---|---|---|---|

## Phân quyền
| Tài nguyên | Thao tác | Vai trò | Điều kiện theo bản ghi | Trường bị ẩn |
|---|---|---|---|---|

## Quy tắc nghiệp vụ
| Từ | Hành động | Điều kiện | Đến | Xử lý đồng thời và gửi lặp |
|---|---|---|---|---|

## Truy vết API
| Mã SPEC | Trang | Method và path | Đầu vào | Phản hồi và lỗi | Test |
|---|---|---|---|---|---|

## Múi giờ, tác vụ nền, dữ liệu mẫu và tích hợp nếu có
