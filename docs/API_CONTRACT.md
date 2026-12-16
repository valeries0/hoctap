# Hợp đồng REST hoctap v1

## Quy ước

Base `/api`, JSON UTF-8, trừ Excel và tệp phản hồi. Mọi endpoint ngoài health, docs, register, login và `GET /academic-catalog` cần `Authorization: Bearer <token>`. S = STUDENT, T = TEACHER, cần phụ trách lớp khi thao tác lớp học phần, A = ADMIN, U = mọi tài khoản đang hoạt động. Actor lấy từ phiên. ID UUID, `:id` là classId trong `/classes`, userId trong `/admin/users`, notificationId trong `/notifications`. Instant ISO 8601 UTC, ngày YYYY-MM-DD hợp lệ, giờ HH:mm địa phương, cho phép 24:00 chỉ ở giờ kết thúc. JSON số hữu hạn, không ép chuỗi thành điểm. Chuỗi trim trừ mật khẩu. Zod strict cho body/query/params, UUID sai trả 400. PATCH khác rỗng, không default khóa vắng. Không có body ngoài phần đã nêu. GET danh sách trả `{items:[...]}` không phân trang trong phạm vi demo, lọc trước theo quyền. Sắp theo code tăng dần, buổi ngày tăng dần, thông báo mới trước. Mọi thành công mặc định 200, tạo mới 201 khi ghi rõ. Không bọc thêm data.

Lỗi `{message:string,code:string}` thông điệp tiếng Việt có nguyên nhân an toàn. Chung 400 VALIDATION gồm JSON hỏng, trường thừa, sai định dạng, giá trị ngoài miền, ngày/ca sai, mảng có khóa trùng. 401 UNAUTHENTICATED cho token thiếu, sai, hết hạn, phiên bị thu hồi hoặc không còn hợp lệ. 403 FORBIDDEN cho sai vai trò, sai lớp hoặc không active khi cần học lớp. 404 NOT_FOUND cho tài nguyên không tồn tại, đường dẫn sai hoặc thông báo không thuộc mình. 409 CONCURRENT_UPDATE khi hết lượt thử transaction, 409 STALE_VERSION khi version lỗi thời, 413 TOO_LARGE, 500 INTERNAL. Không lộ stack hoặc cấu trúc DB. Kiểm xác thực, vai trò, validation, phạm vi bản ghi rồi điều kiện nghiệp vụ. 409 cần refetch trước khi thử lại.

## Kiểu dùng chung

- `User={id,code,email,fullName,phone:string|null,role,locked}`. `Person={id,code,fullName}`. `Auth={token,expiresAt,user:User}`. `Ok={ok:true}`. Mã tài khoản `[A-Za-z0-9_-]{3,32}`, email hợp lệ tối đa 254, họ tên 2–100, phone null hoặc 8–20 ký tự số, khoảng trắng, +, dấu gạch và ngoặc có ít nhất 8 chữ số. Mật khẩu từ 8 ký tự và tối đa 72 byte UTF-8. Chuẩn hóa mã uppercase, email lowercase. Role STUDENT, TEACHER, ADMIN.
- `Slot={weekday:1..7,start:'HH:mm',end:'HH:mm'}` thứ hai = 1. `ClassInput={code,name,semester,academicYear,startsOn,endsOn,capacity,slots:Slot[],departmentId?}`. Mã lớp `[A-Za-z0-9._-]{1,32}`, tên 1–150, semester 1–30, academicYear dạng YYYY-YYYY hai năm liên tiếp, capacity nguyên 1–10000, startsOn <= endsOn, 1–50 ca không giao nhau cùng thứ, từng ca có ngày thực trong khoảng lớp. Học kỳ trim và chuẩn hóa nhất quán khi lọc.
- `Class={id,code,name,semester,academicYear,startsOn,endsOn,capacity,slots:Slot[],isOpen,teacher:Person,enrolledCount,department?:{id,code,name,facultyId,faculty:Unit}}`. Với S bổ sung `{enrolled:boolean,conflict:null|{classId,code,weekday,start,end}}`, conflict là lớp active khác giao lịch đầu tiên theo code, không chứa dữ liệu sinh viên. Với T/A bổ sung `{publicationState:'UNPUBLISHED'|'PUBLISHED'|'CHANGED'}` theo publishedVersion null, bằng gradeVersion hay khác. `Member={enrollmentId,student:Person,joinedAt,withdrawnAt:null|instant}`.
- `Component={id,name,weight,position}`. `Detail={componentId,name,weight,value:number|null}`. `Result={details:Detail[],finalScore:number|null,passed:boolean|null}`. `GradeRow={enrollmentId,student:Person,...Result}`. `Gradebook={version,publicationState,publishedAt:instant|null,scheduledAt:instant|null,components:Component[],rows:GradeRow[]}`. `version` ở đây là CourseClass.gradeVersion. Tất cả Decimal trả JSON number. `Stats={enrolledCount,missingCount,completedCount,passedCount,failedCount,average:number|null,passRate:number|null,histogram:number[11],attendance:{present,absent,excused}}`. Histogram nhóm theo phần nguyên tổng kết 0–10. passRate theo %, average và passRate làm tròn một chữ số. Không có người đủ điểm trả null cho cả hai.
- `Term={academicYear,semester}`. Bộ lọc `termQuery` có `academicYear?`, `semester?`. `q?` là chuỗi trim tối đa 100, tìm substring không phân biệt hoa thường trong mã hoặc tên, với tài khoản thêm email. Query boolean chỉ nhận chuỗi true/false. Query không truyền nghĩa là tất cả trong phạm vi.

## Hệ thống và tài khoản — R01, R02

| Method path | Quyền, màn hình và đầu vào | Thành công | Lỗi riêng |
|---|---|---|---|
| GET /health, GET /health/db | Công khai, hạ tầng | Ok | DB 503 DB_UNAVAILABLE |
| POST /auth/register | Khách, đăng ký `{code,email,fullName,password,majorId}` | 201 `{user,approval:'PENDING'}`, luôn STUDENT, chưa cấp phiên | 409 EMAIL_TAKEN hoặc CODE_TAKEN, gửi role hoặc không chọn ngành hợp lệ trả 400 |
| POST /auth/login | Khách, đăng nhập `{identifier,password}` email hoặc mã, identifier 1–254, password không rỗng tối đa 72 byte | Auth, tạo sid mới | 401 INVALID_CREDENTIALS thông báo chung, 403 ACCOUNT_LOCKED, ACCOUNT_PENDING hoặc ACCOUNT_REJECTED sau kiểm mật khẩu đúng, 409 SESSION_CONFLICT kèm challenge và startedAt |
| POST /auth/replace-session | Khách, gửi `{challenge}` trong 120 giây | Auth, thay thế đúng phiên trước | 409 STALE_CHALLENGE |
| GET /auth/session | U | 204 | 401 |
| POST /auth/logout | U, menu hồ sơ, không body | Ok thu hồi sid, dùng lại token trả 401 | 401 UNAUTHENTICATED |
| GET /me | U, khởi động/hồ sơ | User | 401 |
| GET /me/profile | U, chỉ chính chủ | PrivateProfile, 22 trường tùy chọn, không gồm khoa và ngành | 401 |
| PATCH /me/profile | U, tối thiểu một trường, null để xóa | PrivateProfile sau khi gộp | 400 VALIDATION nếu trường lạ hoặc ngày không hợp lệ |
| PATCH /me | U, hồ sơ `{fullName?,email?,phone?}` | User sau sửa | 409 EMAIL_TAKEN |
| PUT /me/password | U, hồ sơ `{currentPassword,newPassword}` | Ok, thu hồi mọi phiên, về đăng nhập | 400 WRONG_PASSWORD nếu sai mật khẩu hiện tại |
| GET /admin/users | A, tài khoản và chọn giảng viên `?q&role&locked&approval` | `{items:User[]}` | 403 |
| POST /admin/users | A, tạo `{code,email,fullName,password,role,facultyId?}`, TEACHER bắt buộc có khoa, ADMIN không gửi khoa | 201 User, không tạo phiên cho người mới | 409 EMAIL_TAKEN, CODE_TAKEN |
| PATCH /admin/users/:id | A, xét duyệt riêng `{approval: APPROVED hoặc REJECTED}` hoặc tài khoản `{role?,locked?,majorId?,facultyId?}` | User, thay đổi quyền hoặc khóa thu hồi mọi phiên đối tượng | 409 SELF_PROTECTED khi tự khóa/đổi role, ROLE_IN_USE nếu khóa hoặc đổi vai trò cố vấn, hoặc đổi vai trò khi còn lớp phụ trách hay đăng ký kể cả bảo lưu |
| PUT /admin/classes/:id/teacher | A, phân công `{teacherId}` | Class, lặp cùng người giữ nguyên | 404 người/lớp không tồn tại, 409 INVALID_TEACHER nếu sai vai trò hoặc bị khóa |

Khi đổi sang STUDENT, bắt buộc gửi `majorId`. Khi đổi sang TEACHER, bắt buộc gửi `facultyId`. Đổi sang ADMIN không gửi hai trường này. Đổi vai trò xóa liên kết tổ chức cũ. Nếu giữ vai trò, thay đổi phân công qua `PUT /organization/users/:id`. Sai trường hoặc thiếu đơn vị hợp lệ trả 400 VALIDATION.

## Cơ cấu đào tạo và lớp hành chính — R13, R14

`Unit={id,code,name}`, `Subunit={...Unit,facultyId}`, `Room={id,code,cohort,majorId,advisorId}`. Mã đơn vị và lớp hành chính gồm 1–40 ký tự chữ không dấu, số, dấu chấm, gạch dưới hoặc gạch nối, lưu chữ hoa. Tên dài 1–150 ký tự, khóa sinh viên dài 1–40 ký tự. Các thao tác quản trị trả 404 NOT_FOUND khi thiếu bản ghi, 409 ORGANIZATION_CONFLICT khi trùng mã hoặc sai quan hệ.

| Method path | Quyền và đầu vào | Thành công |
|---|---|---|
| GET /academic-catalog | Công khai | `{faculties:Unit[],majors:Subunit[],departments:Subunit[]}` |
| GET /me/organization | U | `{faculty,major,departments:Subunit[],homeroom}`, ngoài departments các mục có thể null. Ngành kèm khoa, lớp gồm id, code, cohort |
| GET /homerooms | S lớp mình, T lớp cố vấn, A mọi lớp | `{items:[{id,code,cohort,major:Unit,faculty:Unit,advisor:Person,students:Person[]}]}` |
| GET /organization | A | Danh mục công khai cùng `homerooms:Room[]`, `users` gồm Person, role, locked và facultyId, departmentIds[], majorId, homeroomId của S/T đã duyệt, `classes` gồm Unit, teacherId, departmentId |
| POST /organization/faculties | A `{code,name}` | 201 Unit |
| POST /organization/majors, POST /organization/departments | A `{code,name,facultyId}` | 201 Subunit |
| POST /organization/homerooms, PUT /organization/homerooms/:id | A `{code,cohort,majorId,advisorId}`. Cố vấn đang hoạt động, thuộc đúng khoa của ngành. Chỉ đổi ngành nếu lớp trống | 201 Room khi tạo, 200 Room khi sửa |
| PUT /organization/users/:id | A gửi `{facultyId,departmentIds:uuid[]}` cho T hoặc `{majorId,homeroomId}` cho S. Mảng thay thế toàn bộ phân công, có thể gồm nhiều khoa. Dùng [] để gỡ hết bộ môn hoặc homeroomId null để gỡ lớp. Lớp hành chính phải cùng ngành | Person |
| PUT /organization/classes/:id | A `{departmentId}`. Cho phép khác khoa của giảng viên | Unit của lớp |

## Phản hồi và báo cáo — R15

`Ticket={id,title,topic,body,createdAt,author:Person,faculty:Unit|null,department:Unit|null,reply:string|null,repliedAt:instant|null,responder:Person|null,files:[{id,name}]}`. Nếu cả khoa và bộ môn đều null thì nơi nhận là Phòng quản lý hệ thống. Không truyền query cho nhóm API này.

| Method path | Quyền và đầu vào | Thành công | Lỗi riêng |
|---|---|---|---|
| GET /feedback/destinations | S, T | `{faculties:Unit[],departments:Unit[],system:boolean}` chỉ gồm nơi có người nhận hợp lệ | 403 |
| GET /feedback | U, phiếu đã gửi hoặc thuộc đơn vị tiếp nhận hiện tại | `{items:Ticket[]}` mới trước | 401 |
| POST /feedback | S, T gửi `{target,title?,topic,body}`. JSON hoặc multipart/form-data với trường `files` lặp lại | 201 Ticket, kèm thông báo cho người nhận đang hoạt động, trừ tác giả | 409 NO_RECIPIENTS nếu không có người nhận, 400 VALIDATION nếu tệp sai |
| POST /feedback/:id/reply | T đúng khoa hoặc bộ môn, A xử lý SYSTEM. `{reply}` | Ticket, tác giả được thông báo | 404 nếu ngoài phạm vi hoặc tự trả lời, 409 ALREADY_REPLIED nếu đã xử lý |
| GET /feedback/:id/files/:fileId | U có quyền xem phiếu | Tệp tải xuống `application/octet-stream` | 404 nếu sai tệp, sai phiếu hoặc ngoài quyền |

`target` nhận `SYSTEM`, `FACULTY:<uuid>` hoặc `DEPARTMENT:<uuid>`. Tiêu đề tối đa 160 ký tự, để trống dùng chủ đề. Chủ đề 1–80 ký tự, nội dung và trả lời 1–4000 ký tự. Tối đa 5 tệp, mỗi tệp tối đa 5 MiB, tên dài 1–220 ký tự, đuôi và chữ ký đầu tệp phải khớp PDF, PNG hoặc JPEG.

## Lớp và đăng ký — R03, R04

| Method path | Quyền, màn hình và đầu vào | Thành công | Lỗi riêng |
|---|---|---|---|
| GET /classes | S tìm lớp hoặc lớp của tôi, T lớp dạy, A phân công. `?q&semester&academicYear&isOpen&mine` | `{items:Class[],terms:Term[]}`. S mặc định xem danh mục, mine=true chỉ active. T luôn chỉ lớp phụ trách, A toàn bộ. terms từ phạm vi trước lọc, mine chỉ dùng cho S | 400 VALIDATION |
| POST /classes | T tạo lớp, ClassInput | 201 Class, teacher hiện tại, isOpen=false | 409 CLASS_CODE_TAKEN |
| GET /classes/:id | S active, T, A, chi tiết | Class | 403 ngoài phạm vi |
| PUT /classes/:id/registration | T tổng quan `{isOpen:boolean}` | Class, idempotent | 403 |
| POST /classes/:id/enrollment | S tìm lớp, không body, không chọn studentId | 201 `{enrollmentId,class:Class}` cả khi phục hồi | 409 CLASS_CLOSED, ALREADY_ENROLLED, CLASS_FULL, SCHEDULE_CONFLICT theo thứ tự. Message ghi sĩ số hoặc mã lớp và giờ trùng |
| DELETE /classes/:id/enrollment | S rút lớp, không body | `{enrollmentId,class:Class}` với enrolled=false | 409 CLASS_CLOSED rồi NOT_ENROLLED |
| GET /classes/:id/students | T tab Sinh viên | `{items:Member[],enrolledCount}` gồm cả bảo lưu, active trước, đếm active | 403 |

## Điểm danh — R05

`Lesson={id,date,version}`. `Mark='PRESENT'|'ABSENT'|'EXCUSED'`. Mọi đường dẫn dưới đây có tiền tố `/classes/:id`.

| Method path | Quyền, đầu vào | Thành công | Lỗi riêng |
|---|---|---|---|
| GET /sessions | T tab Điểm danh | `{items:Lesson[]}` | 403 |
| POST /sessions | T `{date}` thuộc khoảng ngày lớp | 201 Lesson version 0 | 409 SESSION_EXISTS, ngày ngoài khoảng 400 VALIDATION |
| GET /sessions/:sessionId/attendance | T chọn buổi | `{session:Lesson,rows:[{enrollmentId,student:Person,status:Mark|null}]}` chỉ active | 404 nếu buổi sai lớp |
| PUT /sessions/:sessionId/attendance | T `{version,entries:[{enrollmentId,status:Mark}]}` lô 1–10000, version nguyên >=0, không trùng enrollmentId | Cùng kiểu GET, chỉ upsert các hàng gửi, tăng version một lần | 404 sai buổi, 409 STALE_VERSION hoặc INVALID_ENROLLMENT khi bất kỳ người nào không active đúng lớp |
| POST /sessions/:sessionId/qr | T phụ trách, không body | {token,expiresAt,code,name}, thay mã cũ, hiệu lực 5 phút | 403, 404 |
| DELETE /sessions/:sessionId/qr | T phụ trách, {token} | Ok, chỉ đóng mã khớp | 403 |
| GET /my-attendance | S active tab Điểm danh | `{present,absent,excused,unmarked,items:[{sessionId,date,status:Mark|null}]}` gồm tất cả buổi lớp, null chưa ghi | 403 |

Sinh viên gọi `POST /api/attendance/qr` với `{token,confirm}`. Giá trị false xem trước, true xác nhận Có mặt. Phản hồi `{classId,code,name,date,present}`. Lặp xác nhận không tăng phiên bản. Trả 403 nếu không còn đăng ký, 409 ATTENDANCE_MARKED nếu giảng viên đã ghi vắng hoặc có phép, 410 QR_EXPIRED nếu mã không còn hiệu lực.

## Bảng điểm, kết quả và Excel — R06, R07, R08

Tiền tố `/classes/:id`. Tất cả version là số nguyên >=0. Trọng số và điểm tối đa hai chữ số thập phân. Điểm tổng kết chỉ khi có thành phần và mọi điểm đều có, tính tổng có trọng số, làm tròn half-up một chữ số rồi xét >=5.0. Null hiển thị Chưa có điểm.

| Method path | Quyền, đầu vào | Thành công | Lỗi riêng |
|---|---|---|---|
| GET /grades | T tab Bảng điểm | Gradebook, chỉ active | 403 |
| PUT /components | T cấu hình `{version,components:[{id?,name,weight}]}` 1–50, tên 1–80 duy nhất sau trim không phân biệt hoa thường, weight >0 và <=100, thứ tự mảng là position từ 0 | Gradebook, giữ ID cũ, tạo ID nếu thiếu, bỏ thành phần vắng chưa có điểm | 400 WEIGHT_TOTAL khi tổng khác 100, 400 VALIDATION nếu ID trùng/sai lớp, 409 COMPONENT_IN_USE khi bỏ thành phần có điểm kể cả bảo lưu, STALE_VERSION |
| PUT /scores | T `{version,entries:[{enrollmentId,componentId,value:number|null}]}` 1–10000 cặp duy nhất, value 0–10 hoặc null để xóa ô | Gradebook, tăng version một lần cho lô thay đổi, nguyên tử | 409 STALE_VERSION, INVALID_ENROLLMENT, INVALID_COMPONENT nếu không thuộc lớp, 400 VALIDATION nếu điểm sai |
| PUT /publication-schedule | T đặt hoặc thay lịch bằng `{version,scheduledAt}`, thời gian ISO có múi giờ, gửi null để hủy | 200 `{scheduledAt}` | 400 nếu thời điểm không ở tương lai, 409 STALE_VERSION, NO_COMPONENTS, EMPTY_CLASS |
| POST /publications | T công bố hoặc công bố lại `{version}` | 201 `{id,version,publishedAt,recipientCount}`. Lặp phiên bản vừa công bố trả 200 cùng bản, không nhân đôi thông báo | 409 STALE_VERSION, NO_COMPONENTS, EMPTY_CLASS. UI vô hiệu công bố khi PUBLISHED hoặc còn thay đổi chưa lưu |
| GET /results | S active tab Kết quả | `{publication:null}` nếu chưa có bản của mình, ngược lại `{publication:{version,publishedAt,details,finalScore,passed}}` lấy snapshot gần nhất của mình | 403. Không trả version nháp, component hiện tại hay điểm người khác |
| GET /stats | T tab Thống kê | `{stats:Stats,rows:GradeRow[]}` dùng điểm hiện hành cho biểu đồ và lọc | 403 |
| GET /grades.xlsx | T nút Xuất Excel | Binary `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`, Content-Disposition attachment filename an toàn `.xlsx`, Cache-Control no-store. Cột mã, tên, thành phần kèm %, tổng kết, kết quả, trạng thái bản hiện hành | Lỗi JSON như API khác, 403 ngoài lớp |

## Thông báo, lịch và dashboard — R07, R09, R10, R15

`GradeNotice={id,classId,classCode,className,version,kind,createdAt,readAt,canOpen}`, kind là PUBLISHED hoặc REPUBLISHED. `FeedbackNotice={id,feedbackId,type,title,createdAt,readAt}`, type là FEEDBACK hoặc REPLY. `LearningNotice={id,kind,classCode,className,createdAt,readAt,canOpen}` có className là tiêu đề, kind là ANNOUNCEMENT kèm announcementId và homeroomId hoặc MATERIAL kèm materialId và classId. Mọi loại có readAt null khi chưa đọc.

| Method path | Quyền, màn hình và đầu vào | Thành công | Lỗi riêng |
|---|---|---|---|
| GET /notifications | U chuông/danh sách | `{unreadCount,items}`, mảng gồm GradeNotice, LearningNotice và FeedbackNotice của mình còn quyền xem, sắp mới trước | 401 |
| PUT /notifications/:id/read | U thông báo của mình, không body | `{id,readAt}` idempotent, giữ lần đọc đầu | 404 NOT_FOUND nếu của người khác |
| GET /timetable | S active/T phụ trách, lịch tuần `?weekStart=YYYY-MM-DD&academicYear&semester`, weekStart bắt buộc là thứ hai | `{weekStart,terms:[{academicYear,semester,startsOn,endsOn}],items:[{classId,code,name,academicYear,semester,date,weekday,start,end}]}` sinh ngày từ lịch lặp trong khoảng lớp, sắp ngày, giờ, mã | 400 VALIDATION, 403 A |
| GET /dashboard | S trang chủ không query | `{classes:Class[],today:[{classId,code,name,date,start,end}],attendance:[{classId,absent}],unreadCount}` chỉ active, ngày Việt Nam | 401 |
| GET /dashboard | T trang chủ `?academicYear&semester` | `{terms:Term[],stats:Stats,classes:[{class:Class,stats:Stats}]}` tổng theo lượt học active, lọc biểu đồ dựa trên counts/histogram từng lớp | 403 nếu yêu cầu dữ liệu ngoài quyền |
| GET /dashboard | A quản trị `?academicYear&semester` | `{terms:Term[],userCount,usersByRole:{STUDENT,TEACHER,ADMIN},classCount,openCount,publishedCount,publicationCounts:{UNPUBLISHED,PUBLISHED,CHANGED},classes:Class[]}` users toàn hệ thống, các trường lớp theo kỳ, publishedCount gồm PUBLISHED và CHANGED | 400 VALIDATION |

`terms` ở lịch và dashboard là các cặp năm/kỳ duy nhất trong phạm vi trước lọc. Không có dữ liệu trả mảng rỗng, count 0 và thống kê nullable đúng định nghĩa. Thông báo điểm tạo sau commit, retry theo resultId duy nhất. Thông báo phiếu ghi cùng giao dịch với phiếu hoặc câu trả lời. Tên, mã, lỗi và thông điệp render dạng văn bản an toàn. OpenAPI 3.0.3 tại `/api/docs` phải mô tả đầy đủ Bearer, nullable, enum, request, response, status, mã lỗi, file binary và giữ health.

## Học liệu và thông báo lớp

`LearningPost={id,title,message?,url?,fileName?,fileSize?,createdAt,author:{fullName},class:{id,code,name}|null}`. Dung lượng tính theo byte. Biểu mẫu đăng dùng `multipart/form-data`. Tiêu đề bắt buộc tối đa 160 ký tự, lời nhắn tối đa 4000 ký tự, liên kết HTTP(S) tối đa 2048 ký tự. Tối đa một tệp PDF, PNG, JPEG, ZIP, DOCX, PPTX, XLSX hoặc TXT/CSV UTF-8. Sai định dạng trả 400, đạt hoặc vượt giới hạn trả 413.

| Method path | Phạm vi | Thành công |
|---|---|---|
| GET /homerooms/:id/announcements | Sinh viên trong lớp, cố vấn hoặc quản trị viên | `{items:LearningPost[]}`, mới nhất trước |
| POST /homerooms/:id/announcements | Cố vấn gửi title, message và tùy chọn file dưới 10 MiB | 201 LearningPost |
| GET /materials | Thư viện chung cùng học liệu các lớp đang học, đang dạy hoặc mọi lớp nếu là quản trị viên. Có thể lọc theo classId | `{items:LearningPost[]}`, mới nhất trước |
| POST /materials | Giảng viên gửi classId của lớp phụ trách. Quản trị viên bỏ classId để đăng vào thư viện. Gửi title, tùy chọn message, bắt buộc có url hoặc file dưới 50 MiB hoặc cả hai | 201 LearningPost |
| GET /announcements/:id/file hoặc /materials/:id/file | Kiểm tra lại quyền với bài đăng tương ứng | 200 tệp nhị phân, 404 nếu thiếu tệp hoặc mất quyền |

Với tìm kiếm lớp và tài khoản, hệ thống chuẩn hóa dấu tiếng Việt, chữ hoa, chữ thường và khoảng trắng. Kết quả trùng toàn bộ được ưu tiên trước tiền tố, chuỗi con và các từ trong cùng trường.

## Bổ sung tín chỉ và tài chính

Chi tiết kiểu dữ liệu trong OpenAPI tại `/api/docs/`. Khi tạo lớp, `credits` bắt buộc, nguyên 1–10000. Ngành có `totalCredits` mặc định 130. Quản trị cập nhật qua PUT `/api/organization/majors/:id`.

- Sinh viên dùng GET `/api/finance` xem công nợ và giao dịch cá nhân, POST cùng đường dẫn kèm `academicYear`, `semester` để khởi tạo hoặc tiếp tục giao dịch. POST `/api/finance/:id/pay` hoặc `/api/finance/:id/cancel` chỉ áp dụng khi còn chờ. Máy chủ xác định số tiền bằng đồng Việt Nam.
- Quản trị dùng GET `/api/admin/finance` xem tổng từng kỳ, PUT kèm `rate` nguyên từ 1 đến 100.000.000 đồng để thay đơn giá.
- GET `/api/progress` và `/api/progress/recognition` dành cho sinh viên. Xuất PDF yêu cầu `classId` hoặc cặp `academicYear`, `semester`. GET `/api/progress/advisees/:id` chỉ cho cố vấn của sinh viên.
- POST `/api/admin/users/:id/password-reset` cấp mã một lần. POST `/api/auth/reset-password` nhận `token` và `newPassword`. Chỉ lưu mã đã băm trong DB.

## Lịch thi

- GET `/api/exams` trả ngày Việt Nam, kỳ mặc định, lớp và đợt thi trong phạm vi người dùng. Sinh viên đã rút bị loại khỏi sĩ số và quyền xem. Giảng viên chỉ nhận lớp phụ trách. Bộ lọc mã, tên, ngày, kỳ và năm chạy trên danh sách đã kiểm quyền.
- POST `/api/exams` cho giảng viên phụ trách, nhận classId, date (YYYY-MM-DD), time (HH:mm), method và room. Máy chủ khóa lớp để đánh số đợt từ 1, từ chối ngày không sau ngày kết thúc lớp và từ chối trùng giờ cùng ngày trong một lớp. Xem OpenAPI để biết định dạng.

Chỉ khi đợt thi đã qua ngày thi theo giờ Việt Nam và lớp đã công bố điểm thì lịch thi mới hiển thị điểm và KQHT. Với đợt thi hôm nay hoặc đang chờ, API trả cả `score` và `passed` bằng `null`.
