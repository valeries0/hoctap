# Làm việc trong dự án này

Đọc docs/DE_BAI.md, QUY_TRINH.md, docs/TIEN_DO.md rồi đối chiếu SPEC, DESIGN_SYSTEM và KIEN_TRUC trong docs với code. Đề bài và quyết định đã chốt là cơ sở cho tính năng. Mẫu trống chỉ là gợi ý. Không tự mang nghiệp vụ từ dự án khác vào.

- JavaScript, backend CommonJS, frontend JSX/ES modules, hai khoảng trắng, nháy đơn, chấm phẩy. Định danh tiếng Anh, giao diện và lỗi tiếng Việt.
- Express 5. Tách app và server để test. Route mỏng, Zod 4 qua parse trong src/utils/http.js, lỗi HttpError(status, message, code). Không để default của schema PATCH ghi đè trường vắng mặt.
- Khi phát sinh quyền, tạo backend/src/services/permissions.js và kiểm ở API theo vai trò và bản ghi. Giới hạn trường trả về. Nếu có tài khoản, dùng bcryptjs, JWT và cơ chế thu hồi phiên. Không coi việc ẩn nút là kiểm quyền.
- Prisma 6 và PostgreSQL 16. Service quản lý chuyển trạng thái, transaction và ràng buộc DB cho thao tác cạnh tranh. Gửi thông báo sau commit. Lưu UTC. Không reset DB. Không commit bí mật.
- Đổi API thì cập nhật backend/src/docs/openapi.js và backend/tests/*.test.js dùng node:test, strict assert và Ctx. Khi test có ghi DB, dùng DB test riêng và dọn đúng fixture đã tạo.
- React 19, Vite 8, Tailwind 4. Dùng lib/api.js, lib/query.js, cn(), component PascalCase, token styles/index.css. Khi đổi người dùng, loại dữ liệu riêng của phiên cũ. Kiểm tra bàn phím và giảm chuyển động.
- Kết thúc mỗi luồng bằng các lệnh trong README. Ghi rõ phần đã chạy, lỗi còn lại và việc tiếp theo vào docs/TIEN_DO.md.

## Điều phối nhiều agent

Nếu có yêu cầu JSON từ Web Kit, chỉ đọc file thuộc nhiệm vụ trong worktree hiện tại. Đọc docs/TASKS.json và docs/API_CONTRACT.md khi đã có. Không gọi thêm agent, không ghi file, không thực thi lệnh thay đổi dữ liệu. Trả đúng JSON được yêu cầu. Bộ điều phối chịu trách nhiệm ghi file, Git, test và cập nhật tiến độ. Giữ nguyên các quyết định đã chốt trong docs. Nếu thao tác ngoài pipeline, commit các chỉnh sửa cần giữ trước khi chạy lại.

## Điều phối qua chat Codex trong VSCodium

Chỉ áp dụng khi người dùng nhờ điều phối Web Kit trong chat. Nếu là worker nhận yêu cầu JSON, bỏ qua mục này. Tại gốc dự án mới, dùng lệnh cơ sở `node ../web-kit-multi/orchestrator/main.mjs --project .`. Không tự chạy pipeline lồng nhau.

1. Đọc docs/DE_BAI.md. Khi người dùng đã hoàn tất đề và yêu cầu bắt đầu, kiểm tra Git, chỉ commit thay đổi đề bài trong phạm vi yêu cầu nếu cần. Chạy lệnh cơ sở, trình bày câu hỏi trong chat rồi chờ.
2. Khi nhận câu trả lời, nối `--answers -` vào lệnh cơ sở. Truyền nguyên văn qua stdin bằng heredoc có dấu nháy đơn tại dấu phân cách duy nhất, không nội suy nội dung thành lệnh shell. Không đưa bí mật vào câu trả lời. Tóm tắt A/B/C từ docs/CONCEPTS.md và chờ chọn.
3. Chạy lệnh cơ sở với --concept và chữ cái đã chọn. Tóm tắt docs/TASKS.json, những điểm còn thiếu và chi phí phát sinh nếu biết. Khi người dùng yêu cầu triển khai, cài các dependency còn thiếu theo README, kiểm tra Chromium và dùng --run.
4. Nếu PostgreSQL chưa chạy, báo ngay lệnh sudo do pipeline in ra để người dùng nhập trong terminal riêng tại gốc dự án. Không hỏi mật khẩu trong chat và không chạy agent bằng sudo. Chờ pipeline tự kiểm tra lại. Nếu hết thời gian dùng lại --run sau khi DB sẵn sàng.
5. Khi tiếp tục phiên cũ, dùng --status và đọc docs/TASKS.json nếu có. Không chạy lại bước đã lưu. Báo kết quả thật và các lỗi còn lại.
