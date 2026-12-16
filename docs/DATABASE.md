# PostgreSQL 16 et Prisma 6 — dữ liệu hoctap

## Quy ước và migration

Dùng schema hiện có với provider postgresql và prisma-client-js. Tạo migration đầu `backend/prisma/migrations/20261214000100_init_hoctap/migration.sql`, `backend/prisma/migrations/migration_lock.toml` provider postgresql. Không reset, không DROP dữ liệu cũ. Tên bảng và cột giữ đúng tên Prisma dưới đây để khóa SQL tham số hóa. ID tất cả model là `String @id @default(uuid()) @db.Uuid`, FK cùng kiểu. Instant là `DateTime @db.Timestamptz(3)`, createdAt mặc định now(), updatedAt là @updatedAt. Ngày thuần dùng `DateTime @db.Date`. Chuỗi mặc định Text, giới hạn qua Zod và CHECK trọng yếu. `?` là nullable. Mỗi model có id và createdAt, trừ khi ghi khác. Định nghĩa đầy đủ hai phía relation Prisma, đặt tên relation phân biệt vai trò. FK mặc định ON DELETE RESTRICT, ON UPDATE CASCADE. Không có xóa cứng tài khoản, lớp hoặc đăng ký qua API.

## Enum

- `Role` gồm STUDENT, TEACHER, ADMIN.
- `AttendanceStatus` gồm PRESENT, ABSENT, EXCUSED. Không có row nghĩa là chưa ghi nhận.

## Model và chỉ mục

| Model | Trường ngoài id, createdAt | Khóa và index |
|---|---|---|
| User | code String, email String, fullName String, phone String?, profile Json mặc định {}, passwordHash String, role Role default STUDENT, approval Approval default APPROVED, locked Boolean default false, updatedAt | unique code, unique email, index(role,locked) |
| Session | userId → User, expiresAt, revokedAt? | index(userId,revokedAt), index(expiresAt), unique(userId) khi revokedAt null |
| CourseClass | code String, name String, semester String, academicYear String, startsOn Date, endsOn Date, capacity Int, isOpen Boolean default false, teacherId → User, gradeVersion Int default 0, publishedVersion Int?, publishedAt?, updatedAt | unique code, index(teacherId,academicYear,semester), index(academicYear,semester,isOpen) |
| ScheduleSlot | classId → CourseClass, weekday Int, startMinute Int, endMinute Int | unique(classId,weekday,startMinute,endMinute), index(weekday,startMinute,endMinute) |
| Enrollment | classId → CourseClass, studentId → User, joinedAt default now(), withdrawnAt?, updatedAt | unique(classId,studentId), index(studentId,withdrawnAt), index(classId,withdrawnAt) |
| ClassSession | classId → CourseClass, date Date, version Int default 0, qrHash String?, qrExpiresAt Instant?, qrTeacherId UUID?, updatedAt | unique(qrHash), unique(classId,date), unique(id,classId) |
| Attendance | classId UUID, sessionId UUID, enrollmentId UUID, status AttendanceStatus, updatedAt | unique(sessionId,enrollmentId), index(enrollmentId,classId), FK(sessionId,classId) → ClassSession(id,classId), FK(enrollmentId,classId) → Enrollment(id,classId) |
| GradeComponent | classId → CourseClass, name String, weight Decimal(5,2), position Int, updatedAt | unique(id,classId), index(classId,position) |
| Score | classId UUID, enrollmentId UUID, componentId UUID, value Decimal(4,2), updatedAt | unique(enrollmentId,componentId), index(componentId,classId), FK(enrollmentId,classId) → Enrollment(id,classId), FK(componentId,classId) → GradeComponent(id,classId) |
| Publication | classId → CourseClass, version Int, publisherId → User | unique(classId,version), unique(id,classId), index(publisherId) |
| PublicationResult | classId UUID, publicationId UUID, enrollmentId UUID, details Json @db.JsonB, finalScore Decimal(3,1)?, passed Boolean? | unique(publicationId,enrollmentId), index(enrollmentId,createdAt), FK(publicationId,classId) → Publication(id,classId), FK(enrollmentId,classId) → Enrollment(id,classId) |
| Notification | userId → User, resultId → PublicationResult, readAt? | unique(resultId), index(userId,readAt,createdAt) |

Bổ sung `@@unique([id,classId])` cho Enrollment để hỗ trợ các FK kép. Attendance, Score, PublicationResult dùng một cột classId chung cho hai quan hệ để DB cấm ghép nhầm lớp. Nếu Prisma không biểu diễn được hai FK chia sẻ cột, giữ quan hệ theo ID trong Prisma và thêm cặp FK kép tương ứng trong migration SQL, ghi rõ trong chú thích schema và bảo đảm migration chạy được. Không dùng bảng tên Session cho buổi học.

## CHECK và bất biến

- User.code và CourseClass.code chuẩn hóa uppercase, User.email lowercase, tất cả trim. Giới hạn mã tài khoản 3–32, mã lớp 1–32, email tối đa 254. CHECK mã/email khớp dạng chuẩn hóa. Không lưu password thô hoặc JWT. Session.expiresAt > createdAt.
- CourseClass.capacity BETWEEN 1 AND 10000, startsOn <= endsOn, gradeVersion >= 0. publishedVersion và publishedAt đồng thời null hoặc cùng có giá trị, publishedVersion trong [0,gradeVersion]. ScheduleSlot.weekday BETWEEN 1 AND 7, 0 <= startMinute < endMinute <= 1440. Không cho hai ca trong cùng lớp chồng giờ. Service kiểm lớp có ít nhất một ca và ca xuất hiện trong khoảng ngày trước khi tạo cùng transaction.
- Enrollment.withdrawnAt null nghĩa là active. joinedAt là thời điểm kích hoạt gần nhất, createdAt giữ lần đầu. CHECK withdrawnAt null hoặc >= joinedAt. Không lưu sĩ số. Dùng count có điều kiện dưới khóa CourseClass. Sự bảo lưu dựa trên cùng Enrollment.id, không tạo row mới khi đăng ký lại.
- ClassSession.version >= 0. GradeComponent.weight > 0 và <= 100, position >= 0, Score.value từ 0 đến 10. Không có Score nghĩa là chưa có điểm. Không xóa GradeComponent có Score. Service kiểm tổng trọng số bằng 100, tên duy nhất không phân biệt hoa thường và thứ tự theo mảng trong một transaction. Không dùng unique position tức thời gây lỗi khi đổi thứ tự. Các ràng buộc nhiều dòng được bảo vệ bởi khóa lớp và service duy nhất.
- Publication.version >= 0. PublicationResult.details là mảng JSON bất biến `[{componentId,name,weight,value}]` với value number hoặc null. CHECK jsonb_typeof(details) = 'array'. finalScore và passed cùng null hoặc finalScore trong [0,10] và passed đúng bằng finalScore >= 5.0. Bản công bố không phụ thuộc GradeComponent hiện hành. Tra cứu theo Enrollment và Publication.version giảm dần. Không sửa hoặc xóa snapshot khi thay cấu hình, rút hoặc phân công lại.
- Notification có một người nhận xác định qua Enrollment.studentId của result. Service tự lấy userId, không nhận từ client. Chỉ cập nhật readAt. Bản PublicationResult chưa có Notification là nguồn retry sau commit. Không lưu điểm trong nội dung thông báo.

## Bảo mật, thời gian và dữ liệu mẫu

Mọi ID duy nhất vẫn phải qua kiểm quyền theo bản ghi. Bất kỳ select public nào dùng danh sách trường rõ ràng. Email, điện thoại, hash và session không có trong danh sách lớp hoặc báo cáo. Ngày thuần chuyển qua UTC midnight để Prisma không làm lệch ngày. Mốc hiển thị và tính thứ dùng Asia/Ho_Chi_Minh. SQL và Prisma phải cùng tên enum, type, unique, index và FK. Kiểm `prisma validate`, `prisma generate`, `prisma migrate deploy` trên schema test riêng trước HTTP test. Không sửa migration đã áp dụng.

Seed idempotent theo mã/email có tiền tố demo riêng, chỉ tạo dữ liệu mẫu chưa có, từ chối đụng tài khoản ngoài namespace. Mật khẩu lấy từ `DEMO_PASSWORD` khi chạy thủ công, băm bằng bcryptjs. Có ít nhất một admin, hai giảng viên, nhiều sinh viên, nhiều kỳ và trạng thái mở, đóng, đầy, trùng giờ, rút, đã công bố, sửa sau công bố, thiếu điểm, đủ điểm và điểm sát 5,0. Lịch có lớp bao phủ tuần demo. Không seed tự động trong server. Test dùng namespace riêng, xóa đúng Notification → PublicationResult → Publication → Score → Attendance → GradeComponent → ClassSession → Enrollment → ScheduleSlot → CourseClass → Session → User của fixture.

## Cơ cấu đào tạo và phản hồi

Migration `20261215010300_organization_feedback` bổ sung các bảng sau. Các bảng danh mục và lớp hành chính có id UUID và code duy nhất, không dùng createdAt.

| Bảng | Liên kết và ràng buộc |
|---|---|
| Faculty | Tên khoa, quản lý các ngành và bộ môn |
| Major | Tên ngành, facultyId bắt buộc |
| Department | Tên bộ môn, facultyId bắt buộc, unique(id, facultyId) |
| Homeroom | cohort, majorId, advisorId trỏ đến giảng viên, unique(id, majorId) |
| Feedback | authorId, title, topic, body, createdAt. Chỉ một trong facultyId và departmentId được có giá trị. Cả hai null là phòng quản lý hệ thống. reply, responderId và repliedAt được cập nhật cùng nhau |
| FeedbackNotice | userId, feedbackId, type, createdAt, readAt. Duy nhất theo người nhận, phiếu và loại FEEDBACK hoặc REPLY |
| FeedbackFile | feedbackId, name, data kiểu bytea. Chỉ đọc tệp sau kiểm quyền đối với phiếu |

User lưu majorId và homeroomId cho sinh viên, facultyId cho giảng viên. CHECK theo vai trò và khóa ngoại kép đảm bảo sinh viên đúng ngành của lớp. Bảng nối `_TeachingDepartments` có khóa chính (A, B) lần lượt tham chiếu Department và User. Khi đổi vai trò, gỡ các liên kết bộ môn trong cùng giao dịch. Giảng viên có thể tham gia các bộ môn ngoài khoa công tác. Các cột nullable để nâng cấp tài khoản cũ. Đăng ký và đổi vai trò mới bắt buộc liên kết ngành hoặc khoa tương ứng. Tên ngành, khoa cũ trong profile JSON không còn được trả về hay dùng làm căn cứ phân quyền.

Khi thay đổi cố vấn hoặc thành viên, giao dịch khóa tài khoản liên quan trước rồi khóa lớp hành chính. Không chuyển khoa, khóa hoặc đổi vai trò của cố vấn khi chưa bàn giao. CourseClass.departmentId độc lập với khoa công tác của giảng viên. Phiếu, tệp và thông báo được ghi trong cùng một giao dịch. Khi đọc phiếu, thông báo hoặc tải tệp, máy chủ đối chiếu đơn vị hiện tại.

## Học liệu và thông báo lớp

- LearningPost lưu người đăng, tiêu đề, nội dung, liên kết, tên tệp, kích thước và thời gian đăng. homeroomId xác định thông báo lớp hành chính, classId xác định tài liệu lớp học phần. Cả hai cùng trống biểu thị tài liệu thư viện. CHECK ngăn chỉ định cả hai lớp hoặc gửi tệp vượt giới hạn.
- LearningChunk có khóa chính (postId, position), mỗi khối chứa tối đa 1 MiB dữ liệu bytea bất biến. Tải tệp theo thứ tự khối để tránh giữ giao dịch xuyên suốt thời gian truyền.
- LearningNotice duy nhất theo (userId, postId), ghi trong cùng giao dịch với bài đăng và tệp cho sinh viên thuộc lớp tại thời điểm đăng. Chỉ hiện khi còn quyền. Xóa bài đăng sẽ xóa khối và thông báo liên quan.

## Duyệt tài khoản và phiên

User.approval có ba giá trị PENDING, APPROVED và REJECTED. Đăng ký công khai luôn ghi PENDING, các tài khoản trước nâng cấp giữ APPROVED. Chỉ sinh viên có thể ở trạng thái chờ hoặc bị từ chối. Chỉ mục duy nhất có điều kiện Session_userId_active_key giới hạn mỗi người một dòng chưa thu hồi. Khi nâng cấp giữ phiên còn hạn mới nhất, thu hồi các phiên khác. Đăng nhập dọn phiên hết hạn trong giao dịch khóa User.

## Lịch công bố điểm

CourseClass.scheduledAt có kiểu TIMESTAMPTZ(3), có chỉ mục để lấy các lớp đến hạn. Trigger cancel_outdated_release xóa lịch khi gradeVersion, publishedVersion hoặc teacherId thay đổi. Khóa tài khoản giảng viên cũng hủy lịch trong giao dịch. Máy chủ quét khi khởi động rồi sau mỗi lượt 2 giây. Tác vụ khóa User trước CourseClass, kiểm tra lại người phụ trách, phiên bản và thời điểm rồi dùng chung quy trình tạo bản công bố, kết quả và thông báo. Lỗi tạm thời được thử lại ở lượt sau.

## Bổ sung tài chính, tín chỉ và khôi phục tài khoản

- Migration 20261216000500_reset thêm User.resetHash duy nhất và resetExpiresAt, cả hai được xóa khi dùng mã thành công.
- Migration 20261216000600_finance thêm CourseClass.credits và Major.totalCredits với CHECK dương. Mỗi lớp có số tín chỉ cố định từ khi tạo.
- TuitionRate lưu một dòng đơn giá. TuitionPayment lưu giao dịch theo sinh viên và kỳ, thời gian, số tiền và đơn giá tại lúc khởi tạo. Chỉ mục duy nhất có điều kiện giới hạn một giao dịch PENDING cho mỗi sinh viên và kỳ. Chỉ chuyển từ PENDING sang PAID hoặc CANCELLED.
- Enrollment.paymentId trỏ tới giao dịch đã thu. Khoản chưa thu tính trên đăng ký chưa rút. Khoản đã thu giữ đơn giá giao dịch, kể cả sau khi rút. Giao dịch khóa sinh viên trước khi đọc công nợ và khóa chia sẻ dòng đơn giá tới lúc hoàn tất. Không cập nhật lại số tiền lịch sử khi thay đổi đơn giá.

## Lịch thi

Exam tham chiếu CourseClass, duy nhất theo (classId, round) và (classId, date, time). Sĩ số, trạng thái theo ngày, kết quả theo phiên bản công bố và thanh toán toàn kỳ được tính khi đọc. Dữ liệu lịch không lưu bản sao điểm hay hồ sơ sinh viên.
