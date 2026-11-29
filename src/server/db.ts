import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import bcrypt from 'bcryptjs';

const dataDir = path.resolve(process.cwd(), 'data');
fs.mkdirSync(dataDir, { recursive: true });
const dbPath = path.join(dataDir, 'nau-exampro.db');

export const db = new DatabaseSync(dbPath);

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'STUDENT',
    student_code TEXT,
    department TEXT,
    phone TEXT,
    bio TEXT,
    is_locked INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS classes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    color TEXT NOT NULL DEFAULT '#B11116',
    semester TEXT NOT NULL DEFAULT 'HK1 2026-2027',
    teacher_id INTEGER NOT NULL REFERENCES users(id),
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS class_enrollments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    class_id INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
    student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    enrolled_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(class_id, student_id)
  );

  CREATE TABLE IF NOT EXISTS exams (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    class_id INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
    teacher_id INTEGER NOT NULL REFERENCES users(id),
    exam_type TEXT NOT NULL DEFAULT 'MIXED',
    duration_minutes INTEGER NOT NULL DEFAULT 45,
    pass_score REAL NOT NULL DEFAULT 5.0,
    max_attempts INTEGER NOT NULL DEFAULT 2,
    shuffle_questions INTEGER NOT NULL DEFAULT 1,
    shuffle_options INTEGER NOT NULL DEFAULT 1,
    max_violations INTEGER NOT NULL DEFAULT 3,
    is_published INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS questions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    exam_id INTEGER NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
    order_index INTEGER NOT NULL DEFAULT 0,
    type TEXT NOT NULL,
    prompt TEXT NOT NULL,
    options_json TEXT NOT NULL DEFAULT '[]',
    correct_answer_json TEXT NOT NULL DEFAULT '""',
    points REAL NOT NULL DEFAULT 1.0,
    explanation TEXT NOT NULL DEFAULT ''
  );

  CREATE TABLE IF NOT EXISTS exam_attempts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    exam_id INTEGER NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
    student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    status TEXT NOT NULL DEFAULT 'IN_PROGRESS',
    started_at TEXT NOT NULL DEFAULT (datetime('now')),
    submitted_at TEXT,
    duration_seconds INTEGER NOT NULL DEFAULT 0,
    auto_score REAL NOT NULL DEFAULT 0,
    manual_score REAL NOT NULL DEFAULT 0,
    total_score REAL NOT NULL DEFAULT 0,
    max_score REAL NOT NULL DEFAULT 0,
    score_10 REAL NOT NULL DEFAULT 0,
    passed INTEGER NOT NULL DEFAULT 0,
    violation_count INTEGER NOT NULL DEFAULT 0,
    auto_submitted_by_violation INTEGER NOT NULL DEFAULT 0,
    question_order_json TEXT NOT NULL DEFAULT '[]',
    option_orders_json TEXT NOT NULL DEFAULT '{}',
    teacher_summary_feedback TEXT NOT NULL DEFAULT ''
  );

  CREATE TABLE IF NOT EXISTS attempt_answers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    attempt_id INTEGER NOT NULL REFERENCES exam_attempts(id) ON DELETE CASCADE,
    question_id INTEGER NOT NULL REFERENCES questions(id) ON DELETE CASCADE,
    answer_json TEXT NOT NULL DEFAULT '""',
    is_flagged INTEGER NOT NULL DEFAULT 0,
    auto_points REAL NOT NULL DEFAULT 0,
    manual_points REAL,
    final_points REAL NOT NULL DEFAULT 0,
    teacher_comment TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(attempt_id, question_id)
  );

  CREATE TABLE IF NOT EXISTS violations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    attempt_id INTEGER NOT NULL REFERENCES exam_attempts(id) ON DELETE CASCADE,
    type TEXT NOT NULL,
    detail TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS assignments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    class_id INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
    teacher_id INTEGER NOT NULL REFERENCES users(id),
    due_at TEXT NOT NULL,
    max_score REAL NOT NULL DEFAULT 10.0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS assignment_submissions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    assignment_id INTEGER NOT NULL REFERENCES assignments(id) ON DELETE CASCADE,
    student_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    content TEXT NOT NULL,
    attachment_name TEXT NOT NULL DEFAULT '',
    submitted_at TEXT NOT NULL DEFAULT (datetime('now')),
    score REAL,
    feedback TEXT NOT NULL DEFAULT '',
    graded_at TEXT,
    UNIQUE(assignment_id, student_id)
  );

  CREATE TABLE IF NOT EXISTS calendar_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    event_type TEXT NOT NULL DEFAULT 'CLASS',
    class_id INTEGER REFERENCES classes(id) ON DELETE SET NULL,
    start_at TEXT NOT NULL,
    end_at TEXT NOT NULL,
    location TEXT NOT NULL DEFAULT '',
    created_by INTEGER NOT NULL REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS study_groups (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    class_id INTEGER REFERENCES classes(id) ON DELETE SET NULL,
    is_private INTEGER NOT NULL DEFAULT 0,
    join_code TEXT NOT NULL UNIQUE,
    created_by INTEGER NOT NULL REFERENCES users(id),
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS study_group_members (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    group_id INTEGER NOT NULL REFERENCES study_groups(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    joined_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE(group_id, user_id)
  );

  CREATE TABLE IF NOT EXISTS study_messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    group_id INTEGER NOT NULL REFERENCES study_groups(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    content TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS notifications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    link_tab TEXT NOT NULL DEFAULT 'dashboard',
    is_read INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS system_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS audit_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    actor_id INTEGER,
    actor_email TEXT NOT NULL,
    action TEXT NOT NULL,
    target_type TEXT NOT NULL,
    target_id TEXT NOT NULL,
    details TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
`);

export function writeAuditLog(
  actorId: number | null,
  actorEmail: string,
  action: string,
  targetType: string,
  targetId: string | number,
  details = ''
) {
  db.prepare(
    `INSERT INTO audit_logs (actor_id, actor_email, action, target_type, target_id, details) VALUES (?, ?, ?, ?, ?, ?)`
  ).run(actorId, actorEmail, action, targetType, String(targetId), details);
}

export function createNotification(
  userId: number,
  title: string,
  message: string,
  linkTab = 'dashboard'
) {
  db.prepare(
    `INSERT INTO notifications (user_id, title, message, link_tab) VALUES (?, ?, ?, ?)`
  ).run(userId, title, message, linkTab);
}

export function seedDatabase() {
  const existingUsers = db.prepare(`SELECT COUNT(*) as count FROM users`).get() as { count: number };
  if (existingUsers.count > 0) {
    return;
  }

  const adminHash = bcrypt.hashSync('Admin@123', 10);
  const teacherHash = bcrypt.hashSync('Teacher@123', 10);
  const studentHash = bcrypt.hashSync('Student@123', 10);

  const insertUser = db.prepare(`
    INSERT INTO users (name, email, password_hash, role, student_code, department, phone, bio)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const adminId = Number(
    insertUser.run(
      'Quản trị viên NAU',
      'admin@nau.edu.vn',
      adminHash,
      'ADMIN',
      'AD-001',
      'Phòng Công nghệ Thông tin',
      '0238 3855 123',
      'Quản trị hệ thống khảo thí trực tuyến NAU ExamPro.'
    ).lastInsertRowid
  );

  const teacherId = Number(
    insertUser.run(
      'TS. Nguyễn Văn Minh',
      'teacher@nau.edu.vn',
      teacherHash,
      'TEACHER',
      'GV-104',
      'Khoa Công nghệ Thông tin',
      '0912 345 678',
      'Giảng viên chính phụ trách học phần Kỹ thuật phần mềm và Cơ sở dữ liệu.'
    ).lastInsertRowid
  );

  const student1Id = Number(
    insertUser.run(
      'Trần Thị Lan Anh',
      'student@nau.edu.vn',
      studentHash,
      'STUDENT',
      'NAU24001',
      'Lớp K64-CNTT A',
      '0987 654 321',
      'Sinh viên năm 3 chuyên ngành Kỹ thuật phần mềm, Trường Đại học Nghệ An.'
    ).lastInsertRowid
  );

  const student2Id = Number(
    insertUser.run(
      'Lê Hoàng Nam',
      'nam.le@nau.edu.vn',
      studentHash,
      'STUDENT',
      'NAU24002',
      'Lớp K64-CNTT A',
      '0976 112 233',
      'Sinh viên Khoa Công nghệ Thông tin.'
    ).lastInsertRowid
  );

  const student3Id = Number(
    insertUser.run(
      'Phạm Minh Châu',
      'chau.pham@nau.edu.vn',
      studentHash,
      'STUDENT',
      'NAU24003',
      'Lớp K64-CNTT B',
      '0965 443 221',
      'Sinh viên Khoa Công nghệ Thông tin.'
    ).lastInsertRowid
  );

  const student4Id = Number(
    insertUser.run(
      'Nguyễn Đức Huy',
      'huy.nguyen@nau.edu.vn',
      studentHash,
      'STUDENT',
      'NAU24004',
      'Lớp K64-CNTT B',
      '0918 776 554',
      'Sinh viên Khoa Công nghệ Thông tin.'
    ).lastInsertRowid
  );

  // Classes
  const insertClass = db.prepare(`
    INSERT INTO classes (code, name, description, color, semester, teacher_id)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  const class1Id = Number(
    insertClass.run(
      'SE301',
      'Kỹ thuật Phần mềm Hiện đại',
      'Quy trình phát triển phần mềm Agile, kiến trúc hệ thống và kiểm thử tự động.',
      '#B11116',
      'HK1 2026-2027',
      teacherId
    ).lastInsertRowid
  );

  const class2Id = Number(
    insertClass.run(
      'DB204',
      'Cơ sở Dữ liệu PostgreSQL',
      'Thiết kế lược đồ quan hệ, tối ưu truy vấn SQL, giao dịch ACID và phân mảnh dữ liệu.',
      '#0F2952',
      'HK1 2026-2027',
      teacherId
    ).lastInsertRowid
  );

  const class3Id = Number(
    insertClass.run(
      'NW210',
      'Mạng Máy tính & An toàn Thông tin',
      'Giao thức TCP/IP, bảo mật ứng dụng web, mã hóa JWT và phòng chống tấn công.',
      '#9A3412',
      'HK1 2026-2027',
      teacherId
    ).lastInsertRowid
  );

  const insertEnroll = db.prepare(`
    INSERT INTO class_enrollments (class_id, student_id) VALUES (?, ?)
  `);
  for (const sid of [student1Id, student2Id, student3Id, student4Id]) {
    insertEnroll.run(class1Id, sid);
    insertEnroll.run(class2Id, sid);
  }
  insertEnroll.run(class3Id, student1Id);
  insertEnroll.run(class3Id, student3Id);

  // Exams
  const insertExam = db.prepare(`
    INSERT INTO exams (title, description, class_id, teacher_id, exam_type, duration_minutes, pass_score, max_attempts, shuffle_questions, shuffle_options, max_violations, is_published)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const exam1Id = Number(
    insertExam.run(
      'Kiểm tra Giữa kỳ: Kỹ thuật Phần mềm',
      'Đề thi hỗn hợp gồm trắc nghiệm đơn, nhiều đáp án, đúng/sai và 1 câu tự luận phân tích kiến trúc.',
      class1Id,
      teacherId,
      'MIXED',
      30,
      5.0,
      3,
      1,
      1,
      3,
      1
    ).lastInsertRowid
  );

  const exam2Id = Number(
    insertExam.run(
      'Trắc nghiệm Nhanh: PostgreSQL & SQL',
      'Bài kiểm tra kiến thức chuẩn hóa dữ liệu, chỉ mục B-Tree và giao dịch PostgreSQL (chấm điểm tự động 100%).',
      class2Id,
      teacherId,
      'MCQ',
      20,
      5.0,
      3,
      1,
      1,
      3,
      1
    ).lastInsertRowid
  );

  const exam3Id = Number(
    insertExam.run(
      'Đánh giá Chuyên đề: Bảo mật Web & JWT',
      'Đề thi tự luận phân tích luồng xác thực JWT HS256 và cookie HttpOnly.',
      class3Id,
      teacherId,
      'ESSAY',
      40,
      5.0,
      2,
      0,
      0,
      3,
      1
    ).lastInsertRowid
  );

  const insertQuestion = db.prepare(`
    INSERT INTO questions (exam_id, order_index, type, prompt, options_json, correct_answer_json, points, explanation)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  // Exam 1 Questions (Total 10 points: 2 + 2 + 2 + 1 + 3 = 10)
  const q1_1 = Number(
    insertQuestion.run(
      exam1Id,
      1,
      'SINGLE_CHOICE',
      'Trong quy trình Scrum, vai trò nào chịu trách nhiệm tối đa hóa giá trị sản phẩm và quản lý Product Backlog?',
      JSON.stringify([
        { id: 'a', text: 'Scrum Master' },
        { id: 'b', text: 'Product Owner' },
        { id: 'c', text: 'Tech Lead' },
        { id: 'd', text: 'QA Engineer' },
      ]),
      JSON.stringify('b'),
      2,
      'Product Owner quản lý Product Backlog và định hướng giá trị nghiệp vụ.'
    ).lastInsertRowid
  );

  const q1_2 = Number(
    insertQuestion.run(
      exam1Id,
      2,
      'MULTI_CHOICE',
      'Những nguyên lý nào thuộc bộ nguyên lý thiết kế SOLID trong lập trình hướng đối tượng? (Chọn nhiều đáp án)',
      JSON.stringify([
        { id: 'a', text: 'Single Responsibility Principle (Đơn trách nhiệm)' },
        { id: 'b', text: 'Open/Closed Principle (Đóng/Mở)' },
        { id: 'c', text: 'Sequential Coupling Principle' },
        { id: 'd', text: 'Dependency Inversion Principle (Đảo ngược phụ thuộc)' },
      ]),
      JSON.stringify(['a', 'b', 'd']),
      2,
      'SOLID gồm SRP, OCP, LSP, ISP và DIP.'
    ).lastInsertRowid
  );

  const q1_3 = Number(
    insertQuestion.run(
      exam1Id,
      3,
      'TRUE_FALSE',
      'Kiểm thử tích hợp (Integration Testing) nhằm kiểm tra sự phối hợp giữa các module hoặc dịch vụ với nhau.',
      JSON.stringify([
        { id: 'true', text: 'Đúng' },
        { id: 'false', text: 'Sai' },
      ]),
      JSON.stringify('true'),
      2,
      'Đúng — Integration Testing xác minh giao tiếp giữa các thành phần.'
    ).lastInsertRowid
  );

  const q1_4 = Number(
    insertQuestion.run(
      exam1Id,
      4,
      'SINGLE_CHOICE',
      'Mã trạng thái HTTP nào biểu thị yêu cầu tạo mới tài nguyên thành công trên máy chủ REST API?',
      JSON.stringify([
        { id: 'a', text: '200 OK' },
        { id: 'b', text: '201 Created' },
        { id: 'c', text: '204 No Content' },
        { id: 'd', text: '400 Bad Request' },
      ]),
      JSON.stringify('b'),
      1,
      '201 Created phản hồi khi tài nguyên mới được khởi tạo thành công.'
    ).lastInsertRowid
  );

  const q1_5 = Number(
    insertQuestion.run(
      exam1Id,
      5,
      'ESSAY',
      'Trình bày sự khác biệt giữa kiến trúc Monolithic và Microservices, đồng thời nêu 2 tình huống nên ưu tiên dùng Modular Monolith cho dự án đại học.',
      JSON.stringify([]),
      JSON.stringify(''),
      3,
      'Nêu rõ ưu/nhược điểm về triển khai, độ phức tạp mạng, giao dịch dữ liệu và quy mô đội ngũ.'
    ).lastInsertRowid
  );

  // Exam 2 Questions (MCQ only, total 10 points)
  insertQuestion.run(
    exam2Id,
    1,
    'SINGLE_CHOICE',
    'Tính chất nào trong ACID đảm bảo giao dịch hoặc thực hiện trọn vẹn, hoặc hoàn tác hoàn toàn khi có lỗi?',
    JSON.stringify([
      { id: 'a', text: 'Atomicity (Tính nguyên tử)' },
      { id: 'b', text: 'Consistency (Tính nhất quán)' },
      { id: 'c', text: 'Isolation (Tính cô lập)' },
      { id: 'd', text: 'Durability (Tính bền vững)' },
    ]),
    JSON.stringify('a'),
    2.5,
    'Atomicity đảm bảo nguyên tắc tất cả hoặc không có gì.'
  );

  insertQuestion.run(
    exam2Id,
    2,
    'MULTI_CHOICE',
    'Những loại chỉ mục (Index) nào được PostgreSQL hỗ trợ mặc định?',
    JSON.stringify([
      { id: 'a', text: 'B-Tree' },
      { id: 'b', text: 'GIN (Generalized Inverted Index)' },
      { id: 'c', text: 'GiST' },
      { id: 'd', text: 'V-Link Heap' },
    ]),
    JSON.stringify(['a', 'b', 'c']),
    2.5,
    'PostgreSQL hỗ trợ B-Tree, Hash, GiST, SP-GiST, GIN và BRIN.'
  );

  insertQuestion.run(
    exam2Id,
    3,
    'TRUE_FALSE',
    'Trong SQL, mệnh đề HAVING được dùng để lọc kết quả sau khi đã thực hiện gom nhóm GROUP BY.',
    JSON.stringify([
      { id: 'true', text: 'Đúng' },
      { id: 'false', text: 'Sai' },
    ]),
    JSON.stringify('true'),
    2.5,
    'HAVING lọc trên các nhóm dữ liệu sau GROUP BY.'
  );

  insertQuestion.run(
    exam2Id,
    4,
    'SINGLE_CHOICE',
    'Ràng buộc nào đảm bảo giá trị cột tham chiếu tồn tại ở bảng cha?',
    JSON.stringify([
      { id: 'a', text: 'CHECK' },
      { id: 'b', text: 'FOREIGN KEY' },
      { id: 'c', text: 'UNIQUE' },
      { id: 'd', text: 'NOT NULL' },
    ]),
    JSON.stringify('b'),
    2.5,
    'FOREIGN KEY duy trì toàn vẹn tham chiếu giữa các bảng.'
  );

  // Exam 3 Questions (Essay only)
  insertQuestion.run(
    exam3Id,
    1,
    'ESSAY',
    'Giải thích cấu trúc 3 phần của một JSON Web Token (Header, Payload, Signature) và lý do không nên lưu thông tin nhạy cảm trong Payload.',
    JSON.stringify([]),
    JSON.stringify(''),
    5,
    'Payload chỉ được mã hóa Base64Url chứ không mã hóa bí mật.'
  );
  insertQuestion.run(
    exam3Id,
    2,
    'ESSAY',
    'Phân tích vai trò của thuộc tính HttpOnly và SameSite trên cookie phiên đăng nhập trong việc chống tấn công XSS và CSRF.',
    JSON.stringify([]),
    JSON.stringify(''),
    5,
    'HttpOnly chặn JavaScript đọc cookie; SameSite kiểm soát gửi cookie liên trang.'
  );

  // Seed historical published attempts for analytics + 1 submitted attempt awaiting manual grading!
  const insertAttempt = db.prepare(`
    INSERT INTO exam_attempts (exam_id, student_id, status, started_at, submitted_at, duration_seconds, auto_score, manual_score, total_score, max_score, score_10, passed, violation_count, auto_submitted_by_violation, question_order_json, option_orders_json, teacher_summary_feedback)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertAttemptAnswer = db.prepare(`
    INSERT INTO attempt_answers (attempt_id, question_id, answer_json, is_flagged, auto_points, manual_points, final_points, teacher_comment)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  // Attempt 1: Student 1 completed Exam 2 (Published, 10.0)
  insertAttempt.run(
    exam2Id,
    student1Id,
    'PUBLISHED',
    '2026-11-22T08:00:00Z',
    '2026-11-22T08:12:40Z',
    760,
    10,
    0,
    10,
    10,
    10.0,
    1,
    0,
    0,
    '[]',
    '{}',
    'Bài làm xuất sắc, nắm vững kiến thức PostgreSQL.'
  );

  // Attempt 2: Student 2 completed Exam 1 (SUBMITTED - pending teacher essay grading!)
  const pendingAttemptId = Number(
    insertAttempt.run(
      exam1Id,
      student2Id,
      'SUBMITTED',
      '2026-11-27T09:10:00Z',
      '2026-11-27T09:32:15Z',
      1335,
      6.33,
      0,
      6.33,
      10,
      6.33,
      0,
      1,
      0,
      JSON.stringify([q1_1, q1_2, q1_3, q1_4, q1_5]),
      '{}',
      ''
    ).lastInsertRowid
  );

  insertAttemptAnswer.run(pendingAttemptId, q1_1, JSON.stringify('b'), 0, 2, null, 2, '');
  insertAttemptAnswer.run(pendingAttemptId, q1_2, JSON.stringify(['a', 'b']), 0, 1.33, null, 1.33, '');
  insertAttemptAnswer.run(pendingAttemptId, q1_3, JSON.stringify('true'), 0, 2, null, 2, '');
  insertAttemptAnswer.run(pendingAttemptId, q1_4, JSON.stringify('b'), 0, 1, null, 1, '');
  insertAttemptAnswer.run(
    pendingAttemptId,
    q1_5,
    JSON.stringify(
      'Monolithic đóng gói toàn bộ ứng dụng thành một khối thống nhất, dễ phát triển ban đầu và kiểm thử cục bộ. Microservices tách thành các dịch vụ độc lập giao tiếp qua API. Với đồ án đại học quy mô 3-5 sinh viên và thời gian ngắn, Modular Monolith giúp triển khai nhanh gọn và tránh chi phí vận hành phân tán.'
    ),
    0,
    0,
    null,
    0,
    ''
  );
  db.prepare(`INSERT INTO violations (attempt_id, type, detail) VALUES (?, ?, ?)`).run(
    pendingAttemptId,
    'WINDOW_BLUR',
    'Cửa sổ trình duyệt mất tiêu điểm trong 4 giây.'
  );

  // Attempt 3 & 4: Published attempts for rich distribution charts
  insertAttempt.run(
    exam1Id,
    student3Id,
    'PUBLISHED',
    '2026-11-24T14:00:00Z',
    '2026-11-24T14:25:00Z',
    1500,
    5.5,
    2.5,
    8.0,
    10,
    8.0,
    1,
    0,
    0,
    '[]',
    '{}',
    'Phân tích tự luận mạch lạc, ví dụ thực tế tốt.'
  );
  insertAttempt.run(
    exam1Id,
    student4Id,
    'PUBLISHED',
    '2026-11-25T10:00:00Z',
    '2026-11-25T10:28:00Z',
    1680,
    3.0,
    1.5,
    4.5,
    10,
    4.5,
    0,
    2,
    0,
    '[]',
    '{}',
    'Cần ôn tập lại nguyên lý SOLID và tránh chuyển tab khi làm bài.'
  );

  // Assignments
  const insertAssign = db.prepare(`
    INSERT INTO assignments (title, description, class_id, teacher_id, due_at, max_score)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  const assign1Id = Number(
    insertAssign.run(
      'Thiết kế Lược đồ ERD Hệ thống Khảo thí NAU',
      'Vẽ sơ đồ thực thể kết hợp (ERD) và viết script SQL khởi tạo bảng cho đề tài thi trực tuyến, nêu rõ khóa ngoại và chỉ mục.',
      class2Id,
      teacherId,
      '2026-12-06T23:59:00Z',
      10
    ).lastInsertRowid
  );

  insertAssign.run(
    'Viết Đặc tả Use Case & Biểu đồ Tuần tự',
    'Hoàn thiện đặc tả tối thiểu 4 Use Case chính cho phân hệ Giảng viên và Học viên theo chuẩn UML 2.5.',
    class1Id,
    teacherId,
    '2026-12-10T23:59:00Z',
    10
  );

  db.prepare(`
    INSERT INTO assignment_submissions (assignment_id, student_id, content, attachment_name, score, feedback, graded_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    assign1Id,
    student1Id,
    'Em đã thiết kế 12 bảng chuẩn 3NF kèm khóa ngoại ON DELETE CASCADE và chỉ mục B-Tree cho cột email, exam_id.',
    'erd_nau_exampro_lananh.pdf',
    9.2,
    'Thiết kế rõ ràng, chuẩn hóa tốt.',
    '2026-11-28T10:00:00Z'
  );

  // Calendar Events around current date (2026-11 / 2026-12)
  const insertCal = db.prepare(`
    INSERT INTO calendar_events (title, description, event_type, class_id, start_at, end_at, location, created_by)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertCal.run(
    'Thi Giữa kỳ Kỹ thuật Phần mềm',
    'Thi tập trung trực tuyến trên NAU ExamPro.',
    'EXAM',
    class1Id,
    '2026-11-30T08:00:00',
    '2026-11-30T09:00:00',
    'Phòng máy A2-301 / Trực tuyến',
    teacherId
  );
  insertCal.run(
    'Ôn tập Chuẩn hóa CSDL & Index',
    'Giải đáp thắc mắc chuẩn bị kiểm tra học phần DB204.',
    'REVIEW',
    class2Id,
    '2026-12-02T14:00:00',
    '2026-12-02T16:00:00',
    'Giảng đường B1-204',
    teacherId
  );
  insertCal.run(
    'Buổi học Bảo mật JWT & OAuth2',
    'Thực hành cấu hình HttpOnly cookie và phân quyền RBAC.',
    'CLASS',
    class3Id,
    '2026-12-04T07:30:00',
    '2026-12-04T10:00:00',
    'Phòng Lab CNTT-02',
    teacherId
  );
  insertCal.run(
    'Hội thảo Khảo thí Số Đại học Nghệ An',
    'Giới thiệu quy chế thi trực tuyến học kỳ mới.',
    'EVENT',
    null,
    '2026-12-08T08:30:00',
    '2026-12-08T11:00:00',
    'Hội trường Trung tâm NAU',
    adminId
  );

  // Study Groups
  const insertGroup = db.prepare(`
    INSERT INTO study_groups (name, description, class_id, is_private, join_code, created_by)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  const g1Id = Number(
    insertGroup.run(
      'Nhóm Ôn thi K64 — Kỹ thuật Phần mềm',
      'Thảo luận mẫu thiết kế SOLID, UML và luyện đề giữa kỳ.',
      class1Id,
      0,
      'NAUSE301',
      student1Id
    ).lastInsertRowid
  );
  const g2Id = Number(
    insertGroup.run(
      'CLB PostgreSQL & Tối ưu Truy vấn',
      'Chia sẻ bài tập SQL, giải thích EXPLAIN ANALYZE.',
      class2Id,
      1,
      'DB204VIP',
      teacherId
    ).lastInsertRowid
  );

  const insertMember = db.prepare(`INSERT INTO study_group_members (group_id, user_id) VALUES (?, ?)`);
  insertMember.run(g1Id, student1Id);
  insertMember.run(g1Id, student2Id);
  insertMember.run(g1Id, teacherId);
  insertMember.run(g2Id, teacherId);
  insertMember.run(g2Id, student1Id);

  const insertMsg = db.prepare(`INSERT INTO study_messages (group_id, user_id, content) VALUES (?, ?, ?)`);
  insertMsg.run(g1Id, teacherId, 'Chào các em, nhớ xem lại phần câu hỏi nhiều đáp án về nguyên lý SOLID trước khi thi nhé.');
  insertMsg.run(g1Id, student1Id, 'Dạ thầy ơi, câu tự luận có yêu cầu vẽ sơ đồ không ạ hay trình bày luận điểm ạ?');
  insertMsg.run(g1Id, teacherId, 'Các em trình bày rõ luận điểm so sánh và 2 tình huống thực tế là đạt điểm tối đa nhé.');

  // Notifications
  createNotification(
    student1Id,
    'Đã công bố điểm bài thi PostgreSQL',
    'Bạn đạt 10.0/10 điểm bài thi Trắc nghiệm Nhanh: PostgreSQL & SQL.',
    'exams'
  );
  createNotification(
    teacherId,
    'Có bài thi tự luận chờ chấm',
    'Học viên Lê Hoàng Nam vừa nộp bài Kiểm tra Giữa kỳ: Kỹ thuật Phần mềm.',
    'grading'
  );

  // System settings
  const insertSetting = db.prepare(`INSERT INTO system_settings (key, value) VALUES (?, ?)`);
  insertSetting.run('siteName', 'NAU ExamPro — Trường Đại học Nghệ An');
  insertSetting.run('defaultMaxViolations', '3');
  insertSetting.run('defaultPassScore', '5.0');
  insertSetting.run('allowSelfRegistration', 'true');
  insertSetting.run('requireFullscreenExam', 'true');

  // Audit logs
  writeAuditLog(adminId, 'admin@nau.edu.vn', 'SYSTEM_INIT', 'SYSTEM', 'bootstrap', 'Khởi tạo dữ liệu mẫu NAU ExamPro');
  writeAuditLog(teacherId, 'teacher@nau.edu.vn', 'PUBLISH_EXAM', 'EXAM', exam1Id, 'Phát hành đề thi Kiểm tra Giữa kỳ: Kỹ thuật Phần mềm');
}

seedDatabase();
