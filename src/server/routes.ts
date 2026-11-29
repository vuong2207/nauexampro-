import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { Router } from 'express';
import {
  computeScoreDistribution,
  evaluateViolationThreshold,
  gradeExamSubmission,
  round2,
  shuffleArray,
} from '../lib/examEngine.ts';
import type {
  ExamType,
  QuestionOption,
  QuestionType,
  UserRole,
  ViolationType,
} from '../types.ts';
import {
  clearAuthCookie,
  extractAuthToken,
  requireAuth,
  requireRole,
  setAuthCookie,
  signAuthToken,
  verifyAuthToken,
  type AuthedRequest,
} from './auth.ts';
import { createNotification, db, writeAuditLog } from './db.ts';
import {
  extractExamFromUploadedFile,
  generateSampleExamDocxBuffer,
} from './wordImport.ts';

export const apiRouter = Router();

function safeJsonParse<T>(raw: string, fallback: T): T {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function getSetting(key: string, fallback: string): string {
  const row = db.prepare(`SELECT value FROM system_settings WHERE key = ?`).get(key) as
    | { value: string }
    | undefined;
  return row ? row.value : fallback;
}

// ==========================================
// 1. AUTH & PROFILE
// ==========================================
apiRouter.post('/auth/login', async (req, res) => {
  const email = String(req.body?.email ?? '').trim().toLowerCase();
  const password = String(req.body?.password ?? '');

  if (!email || !password) {
    return res.status(400).json({ error: 'Vui lòng nhập đầy đủ email và mật khẩu.' });
  }

  const user = db
    .prepare(
      `SELECT id, name, email, password_hash, role, student_code, department, phone, bio, is_locked, created_at FROM users WHERE LOWER(email) = ?`
    )
    .get(email) as
    | {
        id: number;
        name: string;
        email: string;
        password_hash: string;
        role: UserRole;
        student_code: string | null;
        department: string | null;
        phone: string | null;
        bio: string | null;
        is_locked: number;
        created_at: string;
      }
    | undefined;

  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    return res.status(401).json({ error: 'Email hoặc mật khẩu không chính xác.' });
  }

  if (user.is_locked === 1) {
    return res.status(403).json({ error: 'Tài khoản đã bị khóa. Vui lòng liên hệ Quản trị viên.' });
  }

  const token = await signAuthToken({ userId: user.id, email: user.email, role: user.role });
  setAuthCookie(req, res, token);
  writeAuditLog(user.id, user.email, 'USER_LOGIN', 'USER', user.id, `Đăng nhập (${user.role})`);

  return res.json({
    token,
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      studentCode: user.student_code,
      department: user.department,
      phone: user.phone,
      bio: user.bio,
      isLocked: false,
      createdAt: user.created_at,
    },
  });
});

apiRouter.post('/auth/register', async (req, res) => {
  const allowReg = getSetting('allowSelfRegistration', 'true') === 'true';
  if (!allowReg) {
    return res.status(403).json({ error: 'Hệ thống đang tạm khóa chức năng tự đăng ký.' });
  }

  const name = String(req.body?.name ?? '').trim();
  const email = String(req.body?.email ?? '').trim().toLowerCase();
  const password = String(req.body?.password ?? '');
  const studentCode = String(req.body?.studentCode ?? '').trim() || null;
  const department = String(req.body?.department ?? '').trim() || 'Khoa Công nghệ Thông tin';

  if (name.length < 2 || !email.includes('@') || password.length < 6) {
    return res
      .status(400)
      .json({ error: 'Họ tên tối thiểu 2 ký tự, email hợp lệ và mật khẩu tối thiểu 6 ký tự.' });
  }

  const existing = db.prepare(`SELECT id FROM users WHERE LOWER(email) = ?`).get(email);
  if (existing) {
    return res.status(409).json({ error: 'Email này đã được đăng ký trong hệ thống.' });
  }

  const passwordHash = bcrypt.hashSync(password, 10);
  const result = db
    .prepare(
      `INSERT INTO users (name, email, password_hash, role, student_code, department) VALUES (?, ?, ?, 'STUDENT', ?, ?)`
    )
    .run(name, email, passwordHash, studentCode, department);

  const userId = Number(result.lastInsertRowid);
  // Auto enroll in first public class so new student has immediate learning context
  const firstClass = db.prepare(`SELECT id FROM classes ORDER BY id ASC LIMIT 1`).get() as
    | { id: number }
    | undefined;
  if (firstClass) {
    db.prepare(`INSERT OR IGNORE INTO class_enrollments (class_id, student_id) VALUES (?, ?)`).run(
      firstClass.id,
      userId
    );
  }

  const token = await signAuthToken({ userId, email, role: 'STUDENT' });
  setAuthCookie(req, res, token);
  writeAuditLog(userId, email, 'USER_REGISTER', 'USER', userId, 'Đăng ký tài khoản học viên mới');

  const created = db
    .prepare(
      `SELECT id, name, email, role, student_code, department, phone, bio, is_locked, created_at FROM users WHERE id = ?`
    )
    .get(userId) as Record<string, unknown>;

  return res.status(201).json({
    token,
    user: {
      id: created.id,
      name: created.name,
      email: created.email,
      role: created.role,
      studentCode: created.student_code,
      department: created.department,
      phone: created.phone,
      bio: created.bio,
      isLocked: false,
      createdAt: created.created_at,
    },
  });
});

apiRouter.post('/auth/logout', (req: AuthedRequest, res) => {
  clearAuthCookie(req, res);
  return res.json({ ok: true });
});

apiRouter.get('/auth/me', async (req: AuthedRequest, res) => {
  const token = extractAuthToken(req);
  if (!token) {
    return res.json({ user: null });
  }
  const verified = await verifyAuthToken(token);
  if (!verified) {
    return res.json({ user: null });
  }
  const row = db
    .prepare(
      `SELECT id, name, email, role, student_code, department, phone, bio, is_locked, created_at FROM users WHERE id = ?`
    )
    .get(verified.userId) as Record<string, unknown> | undefined;
  if (!row || Number(row.is_locked) === 1) {
    clearAuthCookie(req, res);
    return res.json({ user: null });
  }
  return res.json({
    user: {
      id: row.id,
      name: row.name,
      email: row.email,
      role: row.role,
      studentCode: row.student_code,
      department: row.department,
      phone: row.phone,
      bio: row.bio,
      isLocked: false,
      createdAt: row.created_at,
    },
  });
});

apiRouter.put('/auth/profile', requireAuth, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const name = String(req.body?.name ?? '').trim();
  const department = String(req.body?.department ?? '').trim() || null;
  const phone = String(req.body?.phone ?? '').trim() || null;
  const bio = String(req.body?.bio ?? '').trim() || null;
  const studentCode = String(req.body?.studentCode ?? '').trim() || null;

  if (name.length < 2) {
    return res.status(400).json({ error: 'Họ và tên phải có ít nhất 2 ký tự.' });
  }

  db.prepare(
    `UPDATE users SET name = ?, department = ?, phone = ?, bio = ?, student_code = ? WHERE id = ?`
  ).run(name, department, phone, bio, studentCode, user.id);

  writeAuditLog(user.id, user.email, 'UPDATE_PROFILE', 'USER', user.id, 'Cập nhật hồ sơ cá nhân');

  const updated = db
    .prepare(
      `SELECT id, name, email, role, student_code, department, phone, bio, is_locked, created_at FROM users WHERE id = ?`
    )
    .get(user.id) as Record<string, unknown>;

  return res.json({
    user: {
      id: updated.id,
      name: updated.name,
      email: updated.email,
      role: updated.role,
      studentCode: updated.student_code,
      department: updated.department,
      phone: updated.phone,
      bio: updated.bio,
      isLocked: Number(updated.is_locked) === 1,
      createdAt: updated.created_at,
    },
  });
});

apiRouter.post('/auth/change-password', requireAuth, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const currentPassword = String(req.body?.currentPassword ?? '');
  const newPassword = String(req.body?.newPassword ?? '');

  if (newPassword.length < 6) {
    return res.status(400).json({ error: 'Mật khẩu mới phải có ít nhất 6 ký tự.' });
  }

  const row = db.prepare(`SELECT password_hash FROM users WHERE id = ?`).get(user.id) as {
    password_hash: string;
  };
  if (!bcrypt.compareSync(currentPassword, row.password_hash)) {
    return res.status(400).json({ error: 'Mật khẩu hiện tại không đúng.' });
  }

  const hash = bcrypt.hashSync(newPassword, 10);
  db.prepare(`UPDATE users SET password_hash = ? WHERE id = ?`).run(hash, user.id);
  writeAuditLog(user.id, user.email, 'CHANGE_PASSWORD', 'USER', user.id, 'Đổi mật khẩu tài khoản');

  return res.json({ ok: true });
});

// ==========================================
// 2. DASHBOARD & ANALYTICS
// ==========================================
apiRouter.get('/dashboard/analytics', requireAuth, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const isStudent = user.role === 'STUDENT';

  const totalExams = (
    db
      .prepare(
        isStudent
          ? `SELECT COUNT(*) as c FROM exams WHERE is_published = 1`
          : `SELECT COUNT(*) as c FROM exams`
      )
      .get() as { c: number }
  ).c;

  const activeClasses = (
    db
      .prepare(
        isStudent
          ? `SELECT COUNT(*) as c FROM class_enrollments WHERE student_id = ?`
          : `SELECT COUNT(*) as c FROM classes`
      )
      .get(...(isStudent ? [user.id] : [])) as { c: number }
  ).c;

  const attemptRows = db
    .prepare(
      isStudent
        ? `SELECT id, exam_id, student_id, status, score_10, passed, violation_count, submitted_at FROM exam_attempts WHERE student_id = ? AND status != 'IN_PROGRESS' ORDER BY submitted_at ASC`
        : `SELECT id, exam_id, student_id, status, score_10, passed, violation_count, submitted_at FROM exam_attempts WHERE status != 'IN_PROGRESS' ORDER BY submitted_at ASC`
    )
    .all(...(isStudent ? [user.id] : [])) as Array<{
    id: number;
    exam_id: number;
    student_id: number;
    status: string;
    score_10: number;
    passed: number;
    violation_count: number;
    submitted_at: string;
  }>;

  const totalAttempts = attemptRows.length;
  const averageScore10 =
    totalAttempts > 0
      ? round2(attemptRows.reduce((sum, a) => sum + Number(a.score_10), 0) / totalAttempts)
      : 0;
  const passedCount = attemptRows.filter((a) => a.passed === 1).length;
  const passRate = totalAttempts > 0 ? Math.round((passedCount / totalAttempts) * 100) : 0;

  const pendingGradingCount = (
    db
      .prepare(
        isStudent
          ? `SELECT COUNT(*) as c FROM exam_attempts WHERE student_id = ? AND status = 'SUBMITTED'`
          : `SELECT COUNT(*) as c FROM exam_attempts WHERE status = 'SUBMITTED'`
      )
      .get(...(isStudent ? [user.id] : [])) as { c: number }
  ).c;

  const totalViolations = attemptRows.reduce((sum, a) => sum + Number(a.violation_count), 0);
  const scoreDistribution = computeScoreDistribution(attemptRows.map((a) => Number(a.score_10)));

  // Trend series grouped by date label
  const byDate = new Map<string, { sum: number; count: number }>();
  for (const a of attemptRows) {
    const day = (a.submitted_at || '').slice(5, 10) || 'Hôm nay';
    const cur = byDate.get(day) ?? { sum: 0, count: 0 };
    cur.sum += Number(a.score_10);
    cur.count += 1;
    byDate.set(day, cur);
  }
  const trendSeries = Array.from(byDate.entries())
    .slice(-7)
    .map(([label, v]) => ({
      label,
      avgScore: round2(v.sum / v.count),
      attempts: v.count,
    }));

  const topStudents = db
    .prepare(
      `SELECT u.id as studentId, u.name, u.student_code as studentCode,
              ROUND(AVG(ea.score_10), 2) as avgScore10,
              COUNT(ea.id) as attemptsCount
       FROM exam_attempts ea
       JOIN users u ON u.id = ea.student_id
       WHERE ea.status != 'IN_PROGRESS'
       GROUP BY u.id
       ORDER BY avgScore10 DESC, attemptsCount DESC
       LIMIT 5`
    )
    .all() as Array<{
    studentId: number;
    name: string;
    studentCode: string | null;
    avgScore10: number;
    attemptsCount: number;
  }>;

  const violationLabels: Record<ViolationType, string> = {
    TAB_SWITCH: 'Chuyển tab trình duyệt',
    WINDOW_BLUR: 'Mất tiêu điểm cửa sổ',
    COPY_PASTE: 'Sao chép / Dán nội dung',
    CONTEXT_MENU: 'Mở menu chuột phải',
    EXIT_FULLSCREEN: 'Thoát toàn màn hình',
    DEVTOOLS_SHORTCUT: 'Phím tắt DevTools',
  };

  const violationRows = db
    .prepare(
      isStudent
        ? `SELECT v.type, COUNT(*) as count FROM violations v JOIN exam_attempts ea ON ea.id = v.attempt_id WHERE ea.student_id = ? GROUP BY v.type ORDER BY count DESC`
        : `SELECT type, COUNT(*) as count FROM violations GROUP BY type ORDER BY count DESC`
    )
    .all(...(isStudent ? [user.id] : [])) as Array<{ type: ViolationType; count: number }>;

  const violationBreakdown = violationRows.map((r) => ({
    type: r.type,
    label: violationLabels[r.type] || r.type,
    count: r.count,
  }));

  const examBreakdownRows = db
    .prepare(
      `SELECT e.id as examId, e.title, c.code as classCode, c.name as className, t.name as teacherName,
              e.exam_type as examType,
              COUNT(CASE WHEN ea.status != 'IN_PROGRESS' THEN 1 END) as attemptsCount,
              COALESCE(ROUND(AVG(CASE WHEN ea.status != 'IN_PROGRESS' THEN ea.score_10 END), 2), 0) as avgScore10,
              COALESCE(SUM(CASE WHEN ea.status != 'IN_PROGRESS' AND ea.passed = 1 THEN 1 ELSE 0 END), 0) as passedInExam,
              COALESCE(SUM(CASE WHEN ea.status != 'IN_PROGRESS' THEN ea.violation_count ELSE 0 END), 0) as violationCount
       FROM exams e
       JOIN classes c ON c.id = e.class_id
       JOIN users t ON t.id = e.teacher_id
       LEFT JOIN exam_attempts ea ON ea.exam_id = e.id AND (? = 0 OR ea.student_id = ?)
       WHERE (? = 0 OR e.is_published = 1)
       GROUP BY e.id
       ORDER BY e.id DESC`
    )
    .all(isStudent ? 1 : 0, user.id, isStudent ? 1 : 0) as Array<{
    examId: number;
    title: string;
    classCode: string;
    className: string;
    teacherName: string;
    examType: ExamType;
    attemptsCount: number;
    avgScore10: number;
    passedInExam: number;
    violationCount: number;
  }>;

  const examBreakdown = examBreakdownRows.map((row) => ({
    examId: row.examId,
    title: row.title,
    classCode: row.classCode,
    className: row.className,
    teacherName: row.teacherName,
    examType: row.examType,
    attemptsCount: Number(row.attemptsCount),
    avgScore10: Number(row.avgScore10),
    passRate:
      Number(row.attemptsCount) > 0
        ? Math.round((Number(row.passedInExam) / Number(row.attemptsCount)) * 100)
        : 0,
    violationCount: Number(row.violationCount),
  }));

  return res.json({
    totalExams,
    totalAttempts,
    passedCount,
    averageScore10,
    passRate,
    pendingGradingCount,
    totalViolations,
    activeClasses,
    scoreDistribution,
    trendSeries,
    topStudents,
    violationBreakdown,
    examBreakdown,
  });
});

// ==========================================
// 3. CLASSES & ENROLLMENTS
// ==========================================
apiRouter.get('/classes', requireAuth, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const rows = db
    .prepare(
      `SELECT c.id, c.code, c.name, c.description, c.color, c.semester, c.teacher_id as teacherId,
              u.name as teacherName, c.created_at as createdAt,
              (SELECT COUNT(*) FROM class_enrollments ce WHERE ce.class_id = c.id) as studentCount,
              EXISTS(SELECT 1 FROM class_enrollments ce2 WHERE ce2.class_id = c.id AND ce2.student_id = ?) as isEnrolled
       FROM classes c
       JOIN users u ON u.id = c.teacher_id
       ORDER BY c.id DESC`
    )
    .all(user.id) as Array<Record<string, unknown>>;

  return res.json({
    classes: rows.map((r) => ({
      ...r,
      isEnrolled: Number(r.isEnrolled) === 1,
    })),
  });
});

apiRouter.post('/classes', requireAuth, requireRole('ADMIN', 'TEACHER'), (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const code = String(req.body?.code ?? '').trim().toUpperCase();
  const name = String(req.body?.name ?? '').trim();
  const description = String(req.body?.description ?? '').trim();
  const color = String(req.body?.color ?? '#B11116').trim();
  const semester = String(req.body?.semester ?? 'HK1 2026-2027').trim();
  const teacherId =
    user.role === 'ADMIN' && req.body?.teacherId ? Number(req.body.teacherId) : user.id;

  if (!code || name.length < 3) {
    return res.status(400).json({ error: 'Mã lớp và tên lớp học không được để trống.' });
  }

  const dup = db.prepare(`SELECT id FROM classes WHERE UPPER(code) = ?`).get(code);
  if (dup) {
    return res.status(409).json({ error: 'Mã lớp học này đã tồn tại.' });
  }

  const result = db
    .prepare(
      `INSERT INTO classes (code, name, description, color, semester, teacher_id) VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(code, name, description, color, semester, teacherId);

  const classId = Number(result.lastInsertRowid);
  writeAuditLog(user.id, user.email, 'CREATE_CLASS', 'CLASS', classId, `Tạo lớp ${code} - ${name}`);
  return res.status(201).json({ id: classId });
});

apiRouter.get('/classes/:id/students', requireAuth, (req: AuthedRequest, res) => {
  const classId = Number(req.params.id);
  const enrolled = db
    .prepare(
      `SELECT u.id, u.name, u.email, u.student_code as studentCode, u.department
       FROM class_enrollments ce
       JOIN users u ON u.id = ce.student_id
       WHERE ce.class_id = ?
       ORDER BY u.name ASC`
    )
    .all(classId);

  const allStudents = db
    .prepare(
      `SELECT id, name, email, student_code as studentCode, department FROM users WHERE role = 'STUDENT' AND is_locked = 0 ORDER BY name ASC`
    )
    .all();

  return res.json({ enrolled, allStudents });
});

apiRouter.post('/classes/:id/enroll', requireAuth, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const classId = Number(req.params.id);
  const targetStudentId =
    user.role === 'STUDENT' ? user.id : Number(req.body?.studentId ?? 0);

  if (!targetStudentId) {
    return res.status(400).json({ error: 'Thiếu thông tin học viên.' });
  }

  const action = req.body?.action === 'remove' ? 'remove' : 'add';
  if (action === 'remove') {
    if (user.role === 'STUDENT' && targetStudentId !== user.id) {
      return res.status(403).json({ error: 'Không có quyền thao tác.' });
    }
    db.prepare(`DELETE FROM class_enrollments WHERE class_id = ? AND student_id = ?`).run(
      classId,
      targetStudentId
    );
    writeAuditLog(user.id, user.email, 'UNENROLL_STUDENT', 'CLASS', classId, `Học viên #${targetStudentId}`);
  } else {
    db.prepare(`INSERT OR IGNORE INTO class_enrollments (class_id, student_id) VALUES (?, ?)`).run(
      classId,
      targetStudentId
    );
    writeAuditLog(user.id, user.email, 'ENROLL_STUDENT', 'CLASS', classId, `Học viên #${targetStudentId}`);
  }

  return res.json({ ok: true });
});

// ==========================================
// 4. EXAMS, QUESTIONS & TAKING EXAMS
// ==========================================
apiRouter.get('/exams', requireAuth, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const rows = db
    .prepare(
      `SELECT e.id, e.title, e.description, e.class_id as classId, c.name as className, c.color as classColor,
              e.teacher_id as teacherId, u.name as teacherName, e.exam_type as examType,
              e.duration_minutes as durationMinutes, e.pass_score as passScore, e.max_attempts as maxAttempts,
              e.shuffle_questions as shuffleQuestions, e.shuffle_options as shuffleOptions,
              e.max_violations as maxViolations, e.is_published as isPublished, e.created_at as createdAt,
              (SELECT COUNT(*) FROM questions q WHERE q.exam_id = e.id) as questionCount,
              (SELECT COALESCE(SUM(q.points), 0) FROM questions q WHERE q.exam_id = e.id) as totalPoints,
              (SELECT COUNT(*) FROM exam_attempts ea WHERE ea.exam_id = e.id AND ea.student_id = ? AND ea.status != 'IN_PROGRESS') as myAttemptsCount,
              (SELECT MAX(ea.score_10) FROM exam_attempts ea WHERE ea.exam_id = e.id AND ea.student_id = ? AND ea.status = 'PUBLISHED') as myBestScore10
       FROM exams e
       JOIN classes c ON c.id = e.class_id
       JOIN users u ON u.id = e.teacher_id
       WHERE (? != 'STUDENT' OR e.is_published = 1)
       ORDER BY e.id DESC`
    )
    .all(user.id, user.id, user.role) as Array<Record<string, unknown>>;

  return res.json({
    exams: rows.map((r) => ({
      ...r,
      shuffleQuestions: Number(r.shuffleQuestions) === 1,
      shuffleOptions: Number(r.shuffleOptions) === 1,
      isPublished: Number(r.isPublished) === 1,
      totalPoints: round2(Number(r.totalPoints || 0)),
      myBestScore10: r.myBestScore10 !== null ? Number(r.myBestScore10) : null,
    })),
  });
});

function insertExamWithQuestions(params: {
  userId: number;
  userEmail: string;
  title: string;
  description: string;
  classId: number;
  examType: ExamType;
  durationMinutes: number;
  passScore: number;
  maxAttempts: number;
  shuffleQuestions: number;
  shuffleOptions: number;
  maxViolations: number;
  isPublished: number;
  questions: Array<Record<string, unknown>>;
  auditAction?: string;
  auditPrefix?: string;
}): number {
  const examRes = db
    .prepare(
      `INSERT INTO exams (title, description, class_id, teacher_id, exam_type, duration_minutes, pass_score, max_attempts, shuffle_questions, shuffle_options, max_violations, is_published)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      params.title,
      params.description,
      params.classId,
      params.userId,
      params.examType,
      params.durationMinutes,
      params.passScore,
      params.maxAttempts,
      params.shuffleQuestions,
      params.shuffleOptions,
      params.maxViolations,
      params.isPublished
    );

  const examId = Number(examRes.lastInsertRowid);
  const insertQ = db.prepare(
    `INSERT INTO questions (exam_id, order_index, type, prompt, options_json, correct_answer_json, points, explanation)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  );

  params.questions.forEach((q: Record<string, unknown>, idx: number) => {
    const qType = String(q.type ?? 'SINGLE_CHOICE') as QuestionType;
    const prompt = String(q.prompt ?? '').trim();
    const options = Array.isArray(q.options) ? q.options : [];
    const correctAnswer = q.correctAnswer ?? '';
    const points = Math.max(0.25, Number(q.points ?? 1));
    const explanation = String(q.explanation ?? '').trim();

    insertQ.run(
      examId,
      idx + 1,
      qType,
      prompt,
      JSON.stringify(options),
      JSON.stringify(correctAnswer),
      points,
      explanation
    );
  });

  writeAuditLog(
    params.userId,
    params.userEmail,
    params.auditAction ?? 'CREATE_EXAM',
    'EXAM',
    examId,
    `${params.auditPrefix ?? 'Tạo đề thi'} "${params.title}" (${params.questions.length} câu)`
  );

  return examId;
}

apiRouter.get('/exams/word-template', requireAuth, async (_req: AuthedRequest, res) => {
  try {
    const buffer = await generateSampleExamDocxBuffer();
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    );
    res.setHeader('Content-Disposition', 'attachment; filename="de_thi_mau_NAU_ExamPro.docx"');
    return res.send(buffer);
  } catch {
    return res.status(500).json({ error: 'Không thể tạo file Word mẫu.' });
  }
});

apiRouter.post('/exams/import-word', requireAuth, requireRole('ADMIN', 'TEACHER'), async (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const fileName = String(req.body?.fileName ?? '').trim();
  const rawBase64 = String(req.body?.fileBase64 ?? '').trim();
  const autoCreate = Boolean(req.body?.autoCreate);
  const classId = Number(req.body?.classId);

  if (!fileName || !rawBase64) {
    return res.status(400).json({ error: 'Vui lòng chọn file Word (.docx) cần nhập.' });
  }

  const cleanBase64 = rawBase64.includes(',') ? rawBase64.split(',').pop() ?? '' : rawBase64;
  let buffer: Buffer;
  try {
    buffer = Buffer.from(cleanBase64, 'base64');
  } catch {
    return res.status(400).json({ error: 'Dữ liệu file tải lên không hợp lệ.' });
  }

  if (buffer.length === 0) {
    return res.status(400).json({ error: 'File tải lên bị rỗng.' });
  }
  if (buffer.length > 10 * 1024 * 1024) {
    return res.status(400).json({ error: 'Kích thước file vượt quá giới hạn 10MB.' });
  }

  try {
    const parsed = await extractExamFromUploadedFile(fileName, buffer);
    const titleOverride = String(req.body?.titleOverride ?? '').trim();
    if (titleOverride) parsed.title = titleOverride;
    if (req.body?.durationMinutes !== undefined && Number(req.body.durationMinutes) >= 5) {
      parsed.durationMinutes = Math.max(5, Number(req.body.durationMinutes));
    }
    if (req.body?.passScore !== undefined && Number.isFinite(Number(req.body.passScore))) {
      parsed.passScore = Math.max(0, Math.min(10, Number(req.body.passScore)));
    }

    const totalPoints = round2(parsed.questions.reduce((sum, q) => sum + Number(q.points), 0));

    if (!autoCreate) {
      return res.json({
        parsed,
        questionCount: parsed.questions.length,
        totalPoints,
      });
    }

    if (!classId) {
      return res.status(400).json({ error: 'Vui lòng chọn lớp học phần để tự động tạo đề thi.' });
    }
    const targetClass = db.prepare(`SELECT id FROM classes WHERE id = ?`).get(classId);
    if (!targetClass) {
      return res.status(400).json({ error: 'Lớp học phần được chọn không tồn tại.' });
    }

    const maxAttempts = Math.max(1, Number(req.body?.maxAttempts ?? 2));
    const maxViolations = Math.max(1, Number(req.body?.maxViolations ?? 3));
    const shuffleQuestions = req.body?.shuffleQuestions !== false ? 1 : 0;
    const shuffleOptions = req.body?.shuffleOptions !== false ? 1 : 0;
    const isPublished = req.body?.isPublished !== false ? 1 : 0;

    const examId = insertExamWithQuestions({
      userId: user.id,
      userEmail: user.email,
      title: parsed.title,
      description: parsed.description,
      classId,
      examType: parsed.examType,
      durationMinutes: parsed.durationMinutes,
      passScore: parsed.passScore,
      maxAttempts,
      shuffleQuestions,
      shuffleOptions,
      maxViolations,
      isPublished,
      questions: parsed.questions as unknown as Array<Record<string, unknown>>,
      auditAction: 'IMPORT_WORD_EXAM',
      auditPrefix: `Tạo đề thi từ Word (${fileName})`,
    });

    return res.status(201).json({
      createdExamId: examId,
      parsed,
      questionCount: parsed.questions.length,
      totalPoints,
    });
  } catch (err) {
    return res.status(400).json({
      error: err instanceof Error ? err.message : 'Không thể đọc và tạo đề thi từ file Word.',
    });
  }
});

apiRouter.post('/exams', requireAuth, requireRole('ADMIN', 'TEACHER'), (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const title = String(req.body?.title ?? '').trim();
  const description = String(req.body?.description ?? '').trim();
  const classId = Number(req.body?.classId);
  const examType = String(req.body?.examType ?? 'MIXED') as ExamType;
  const durationMinutes = Math.max(5, Number(req.body?.durationMinutes ?? 30));
  const passScore = Math.max(0, Math.min(10, Number(req.body?.passScore ?? 5)));
  const maxAttempts = Math.max(1, Number(req.body?.maxAttempts ?? 2));
  const shuffleQuestions = req.body?.shuffleQuestions ? 1 : 0;
  const shuffleOptions = req.body?.shuffleOptions ? 1 : 0;
  const maxViolations = Math.max(1, Number(req.body?.maxViolations ?? 3));
  const isPublished = req.body?.isPublished !== false ? 1 : 0;
  const questions = Array.isArray(req.body?.questions) ? req.body.questions : [];

  if (!title || !classId || questions.length === 0) {
    return res.status(400).json({ error: 'Vui lòng nhập tiêu đề, lớp học và ít nhất 1 câu hỏi.' });
  }

  const targetClass = db.prepare(`SELECT id FROM classes WHERE id = ?`).get(classId);
  if (!targetClass) {
    return res.status(400).json({ error: 'Lớp học phần được chọn không tồn tại.' });
  }

  for (let i = 0; i < questions.length; i += 1) {
    const prompt = String((questions[i] as Record<string, unknown>)?.prompt ?? '').trim();
    if (!prompt) {
      return res.status(400).json({ error: `Câu hỏi số ${i + 1} chưa có nội dung.` });
    }
  }

  const examId = insertExamWithQuestions({
    userId: user.id,
    userEmail: user.email,
    title,
    description,
    classId,
    examType,
    durationMinutes,
    passScore,
    maxAttempts,
    shuffleQuestions,
    shuffleOptions,
    maxViolations,
    isPublished,
    questions,
  });

  return res.status(201).json({ id: examId });
});

apiRouter.post('/exams/:id/toggle-publish', requireAuth, requireRole('ADMIN', 'TEACHER'), (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const examId = Number(req.params.id);
  const exam = db.prepare(`SELECT id, is_published, title FROM exams WHERE id = ?`).get(examId) as
    | { id: number; is_published: number; title: string }
    | undefined;
  if (!exam) return res.status(404).json({ error: 'Không tìm thấy đề thi.' });

  const next = exam.is_published === 1 ? 0 : 1;
  db.prepare(`UPDATE exams SET is_published = ? WHERE id = ?`).run(next, examId);
  writeAuditLog(user.id, user.email, next ? 'PUBLISH_EXAM' : 'UNPUBLISH_EXAM', 'EXAM', examId, exam.title);
  return res.json({ isPublished: next === 1 });
});

apiRouter.post('/exams/:id/start', requireAuth, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const examId = Number(req.params.id);

  const exam = db
    .prepare(
      `SELECT e.*, c.name as class_name FROM exams e JOIN classes c ON c.id = e.class_id WHERE e.id = ?`
    )
    .get(examId) as Record<string, unknown> | undefined;

  if (!exam) {
    return res.status(404).json({ error: 'Không tìm thấy đề thi.' });
  }
  if (user.role === 'STUDENT' && Number(exam.is_published) !== 1) {
    return res.status(403).json({ error: 'Đề thi chưa được phát hành.' });
  }

  // Resume existing in-progress attempt if present
  const existingInProgress = db
    .prepare(`SELECT id FROM exam_attempts WHERE exam_id = ? AND student_id = ? AND status = 'IN_PROGRESS' ORDER BY id DESC LIMIT 1`)
    .get(examId, user.id) as { id: number } | undefined;

  if (existingInProgress) {
    return res.json({ attemptId: existingInProgress.id });
  }

  const finishedCount = (
    db
      .prepare(
        `SELECT COUNT(*) as c FROM exam_attempts WHERE exam_id = ? AND student_id = ? AND status != 'IN_PROGRESS'`
      )
      .get(examId, user.id) as { c: number }
  ).c;

  if (finishedCount >= Number(exam.max_attempts)) {
    return res.status(400).json({
      error: `Bạn đã hết số lượt làm bài cho phép (${exam.max_attempts} lượt).`,
    });
  }

  const questions = db
    .prepare(`SELECT id, options_json, type, points FROM questions WHERE exam_id = ? ORDER BY order_index ASC`)
    .all(examId) as Array<{ id: number; options_json: string; type: QuestionType; points: number }>;

  const orderedQuestions =
    Number(exam.shuffle_questions) === 1 ? shuffleArray(questions) : questions;
  const questionOrder = orderedQuestions.map((q) => q.id);

  const optionOrders: Record<number, string[]> = {};
  for (const q of orderedQuestions) {
    const opts = safeJsonParse<QuestionOption[]>(q.options_json, []);
    if (opts.length > 0 && Number(exam.shuffle_options) === 1 && q.type !== 'TRUE_FALSE') {
      optionOrders[q.id] = shuffleArray(opts).map((o) => o.id);
    } else {
      optionOrders[q.id] = opts.map((o) => o.id);
    }
  }

  const maxScore = round2(questions.reduce((sum, q) => sum + Number(q.points), 0));

  const resAttempt = db
    .prepare(
      `INSERT INTO exam_attempts (exam_id, student_id, status, max_score, question_order_json, option_orders_json)
       VALUES (?, ?, 'IN_PROGRESS', ?, ?, ?)`
    )
    .run(examId, user.id, maxScore, JSON.stringify(questionOrder), JSON.stringify(optionOrders));

  const attemptId = Number(resAttempt.lastInsertRowid);
  writeAuditLog(user.id, user.email, 'START_EXAM', 'ATTEMPT', attemptId, `Bắt đầu đề thi #${examId}`);

  return res.status(201).json({ attemptId });
});

function buildAttemptDetail(attemptId: number, includeCorrectAnswers: boolean) {
  const attempt = db
    .prepare(
      `SELECT ea.*, e.title as exam_title, e.description as exam_description, e.exam_type,
              e.duration_minutes, e.pass_score, e.max_violations,
              c.code as class_code, c.name as class_name, c.semester as class_semester,
              t.name as teacher_name,
              u.name as student_name, u.email as student_email, u.student_code,
              u.department as student_department, u.phone as student_phone
       FROM exam_attempts ea
       JOIN exams e ON e.id = ea.exam_id
       JOIN classes c ON c.id = e.class_id
       JOIN users t ON t.id = e.teacher_id
       JOIN users u ON u.id = ea.student_id
       WHERE ea.id = ?`
    )
    .get(attemptId) as Record<string, unknown> | undefined;

  if (!attempt) return null;

  const rawQuestions = db
    .prepare(`SELECT * FROM questions WHERE exam_id = ? ORDER BY order_index ASC`)
    .all(Number(attempt.exam_id)) as Array<Record<string, unknown>>;

  const questionOrder = safeJsonParse<number[]>(String(attempt.question_order_json), []);
  const optionOrders = safeJsonParse<Record<string, string[]>>(String(attempt.option_orders_json), {});

  const qById = new Map<number, Record<string, unknown>>();
  for (const q of rawQuestions) qById.set(Number(q.id), q);

  const orderedRaw =
    questionOrder.length > 0
      ? questionOrder.map((id) => qById.get(id)).filter((q): q is Record<string, unknown> => Boolean(q))
      : rawQuestions;

  const questions = orderedRaw.map((q, index) => {
    const qId = Number(q.id);
    const opts = safeJsonParse<QuestionOption[]>(String(q.options_json), []);
    const optOrder = optionOrders[String(qId)];
    let orderedOpts = opts;
    if (optOrder && optOrder.length > 0) {
      const optMap = new Map(opts.map((o) => [o.id, o]));
      orderedOpts = optOrder.map((oid) => optMap.get(oid)).filter((o): o is QuestionOption => Boolean(o));
    }

    return {
      id: qId,
      examId: Number(q.exam_id),
      orderIndex: index + 1,
      type: q.type as QuestionType,
      prompt: String(q.prompt),
      options: orderedOpts,
      points: Number(q.points),
      ...(includeCorrectAnswers
        ? {
            correctAnswer: safeJsonParse<string | string[]>(String(q.correct_answer_json), ''),
            explanation: String(q.explanation ?? ''),
          }
        : {}),
    };
  });

  const answerRows = db
    .prepare(`SELECT * FROM attempt_answers WHERE attempt_id = ?`)
    .all(attemptId) as Array<Record<string, unknown>>;

  const answers = answerRows.map((a) => ({
    questionId: Number(a.question_id),
    answer: safeJsonParse<string | string[]>(String(a.answer_json), ''),
    isFlagged: Number(a.is_flagged) === 1,
    autoPoints: Number(a.auto_points),
    manualPoints: a.manual_points !== null ? Number(a.manual_points) : null,
    finalPoints: Number(a.final_points),
    teacherComment: String(a.teacher_comment ?? ''),
  }));

  const violations = db
    .prepare(`SELECT id, attempt_id as attemptId, type, detail, created_at as createdAt FROM violations WHERE attempt_id = ? ORDER BY id DESC`)
    .all(attemptId);

  return {
    id: Number(attempt.id),
    examId: Number(attempt.exam_id),
    examTitle: String(attempt.exam_title),
    examDescription: String(attempt.exam_description ?? ''),
    examType: attempt.exam_type as ExamType,
    classCode: String(attempt.class_code ?? ''),
    className: String(attempt.class_name),
    semester: String(attempt.class_semester ?? ''),
    teacherName: String(attempt.teacher_name ?? ''),
    studentId: Number(attempt.student_id),
    studentName: String(attempt.student_name),
    studentEmail: String(attempt.student_email),
    studentCode: attempt.student_code ? String(attempt.student_code) : null,
    studentDepartment: attempt.student_department ? String(attempt.student_department) : null,
    studentPhone: attempt.student_phone ? String(attempt.student_phone) : null,
    status: String(attempt.status),
    startedAt: String(attempt.started_at),
    submittedAt: attempt.submitted_at ? String(attempt.submitted_at) : null,
    durationSeconds: Number(attempt.duration_seconds),
    durationLimitMinutes: Number(attempt.duration_minutes),
    autoScore: Number(attempt.auto_score),
    manualScore: Number(attempt.manual_score),
    totalScore: Number(attempt.total_score),
    maxScore: Number(attempt.max_score),
    score10: Number(attempt.score_10),
    passScore: Number(attempt.pass_score),
    passed: Number(attempt.passed) === 1,
    violationCount: Number(attempt.violation_count),
    maxViolations: Number(attempt.max_violations),
    autoSubmittedByViolation: Number(attempt.auto_submitted_by_violation) === 1,
    teacherSummaryFeedback: String(attempt.teacher_summary_feedback ?? ''),
    questions,
    answers,
    violations,
  };
}

apiRouter.get('/attempts', requireAuth, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const isStudent = user.role === 'STUDENT';
  const rows = db
    .prepare(
      `SELECT ea.id, ea.exam_id as examId, e.title as examTitle, e.exam_type as examType, c.name as className,
              ea.student_id as studentId, u.name as studentName, u.email as studentEmail, u.student_code as studentCode,
              ea.status, ea.started_at as startedAt, ea.submitted_at as submittedAt, ea.duration_seconds as durationSeconds,
              e.duration_minutes as durationLimitMinutes, ea.auto_score as autoScore, ea.manual_score as manualScore,
              ea.total_score as totalScore, ea.max_score as maxScore, ea.score_10 as score10, e.pass_score as passScore,
              ea.passed, ea.violation_count as violationCount, e.max_violations as maxViolations,
              ea.auto_submitted_by_violation as autoSubmittedByViolation, ea.teacher_summary_feedback as teacherSummaryFeedback
       FROM exam_attempts ea
       JOIN exams e ON e.id = ea.exam_id
       JOIN classes c ON c.id = e.class_id
       JOIN users u ON u.id = ea.student_id
       WHERE (? = 0 OR ea.student_id = ?) AND ea.status != 'IN_PROGRESS'
       ORDER BY ea.id DESC`
    )
    .all(isStudent ? 1 : 0, user.id) as Array<Record<string, unknown>>;

  return res.json({
    attempts: rows.map((r) => ({
      ...r,
      passed: Number(r.passed) === 1,
      autoSubmittedByViolation: Number(r.autoSubmittedByViolation) === 1,
    })),
  });
});

apiRouter.get('/attempts/:id', requireAuth, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const attemptId = Number(req.params.id);
  const raw = db.prepare(`SELECT student_id, status FROM exam_attempts WHERE id = ?`).get(attemptId) as
    | { student_id: number; status: string }
    | undefined;

  if (!raw) return res.status(404).json({ error: 'Không tìm thấy lượt thi.' });
  if (user.role === 'STUDENT' && raw.student_id !== user.id) {
    return res.status(403).json({ error: 'Bạn không có quyền xem bài thi này.' });
  }

  const includeCorrectAnswers = user.role !== 'STUDENT' || raw.status === 'PUBLISHED';
  const detail = buildAttemptDetail(attemptId, includeCorrectAnswers);
  return res.json({ attempt: detail });
});

apiRouter.put('/attempts/:id/answer', requireAuth, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const attemptId = Number(req.params.id);
  const questionId = Number(req.body?.questionId);
  const answer = req.body?.answer ?? '';
  const isFlagged = req.body?.isFlagged ? 1 : 0;

  const attempt = db.prepare(`SELECT student_id, status FROM exam_attempts WHERE id = ?`).get(attemptId) as
    | { student_id: number; status: string }
    | undefined;

  if (!attempt) return res.status(404).json({ error: 'Không tìm thấy lượt thi.' });
  if (attempt.student_id !== user.id) return res.status(403).json({ error: 'Không có quyền.' });
  if (attempt.status !== 'IN_PROGRESS') {
    return res.status(400).json({ error: 'Bài thi đã nộp, không thể chỉnh sửa.' });
  }

  db.prepare(
    `INSERT INTO attempt_answers (attempt_id, question_id, answer_json, is_flagged, updated_at)
     VALUES (?, ?, ?, ?, datetime('now'))
     ON CONFLICT(attempt_id, question_id) DO UPDATE SET
       answer_json = excluded.answer_json,
       is_flagged = excluded.is_flagged,
       updated_at = datetime('now')`
  ).run(attemptId, questionId, JSON.stringify(answer), isFlagged);

  return res.json({ ok: true, savedAt: new Date().toISOString() });
});

function finalizeAttemptSubmission(attemptId: number, elapsedSeconds: number, byViolation: boolean) {
  const attempt = db
    .prepare(
      `SELECT ea.*, e.pass_score, e.teacher_id, e.title as exam_title
       FROM exam_attempts ea JOIN exams e ON e.id = ea.exam_id WHERE ea.id = ?`
    )
    .get(attemptId) as Record<string, unknown> | undefined;
  if (!attempt || attempt.status !== 'IN_PROGRESS') return null;

  const questions = db
    .prepare(`SELECT id, type, correct_answer_json, points FROM questions WHERE exam_id = ?`)
    .all(Number(attempt.exam_id)) as Array<{
    id: number;
    type: QuestionType;
    correct_answer_json: string;
    points: number;
  }>;

  const answerRows = db
    .prepare(`SELECT question_id, answer_json FROM attempt_answers WHERE attempt_id = ?`)
    .all(attemptId) as Array<{ question_id: number; answer_json: string }>;

  const answersMap: Record<number, string | string[]> = {};
  for (const row of answerRows) {
    answersMap[row.question_id] = safeJsonParse<string | string[]>(row.answer_json, '');
  }

  const gradable = questions.map((q) => ({
    id: q.id,
    type: q.type,
    correctAnswer: safeJsonParse<string | string[]>(q.correct_answer_json, ''),
    points: Number(q.points),
  }));

  const summary = gradeExamSubmission(gradable, answersMap, Number(attempt.pass_score));

  const updateAns = db.prepare(
    `INSERT INTO attempt_answers (attempt_id, question_id, answer_json, auto_points, final_points)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(attempt_id, question_id) DO UPDATE SET
       auto_points = excluded.auto_points,
       final_points = excluded.final_points`
  );

  for (const r of summary.results) {
    updateAns.run(
      attemptId,
      r.questionId,
      JSON.stringify(answersMap[r.questionId] ?? ''),
      r.autoPoints,
      r.autoPoints
    );
  }

  const finalStatus = summary.needsManualGrading ? 'SUBMITTED' : 'PUBLISHED';
  const durationSeconds = Math.max(1, Math.round(elapsedSeconds));

  db.prepare(
    `UPDATE exam_attempts
     SET status = ?, submitted_at = datetime('now'), duration_seconds = ?,
         auto_score = ?, manual_score = 0, total_score = ?, max_score = ?,
         score_10 = ?, passed = ?, auto_submitted_by_violation = ?
     WHERE id = ?`
  ).run(
    finalStatus,
    durationSeconds,
    summary.autoScore,
    summary.autoScore,
    summary.maxScore,
    summary.score10,
    summary.passed ? 1 : 0,
    byViolation ? 1 : 0,
    attemptId
  );

  if (summary.needsManualGrading) {
    createNotification(
      Number(attempt.teacher_id),
      'Có bài thi chờ chấm tự luận',
      `Bài thi "${attempt.exam_title}" vừa được nộp và đang chờ chấm điểm tự luận.`,
      'grading'
    );
  } else {
    createNotification(
      Number(attempt.student_id),
      'Kết quả thi đã được công bố',
      `Bài thi "${attempt.exam_title}" đạt ${summary.score10}/10 điểm.`,
      'exams'
    );
  }

  return finalStatus;
}

apiRouter.post('/attempts/:id/violation', requireAuth, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const attemptId = Number(req.params.id);
  const type = String(req.body?.type ?? 'TAB_SWITCH') as ViolationType;
  const detail = String(req.body?.detail ?? '').trim();
  const elapsedSeconds = Number(req.body?.elapsedSeconds ?? 60);

  const attempt = db
    .prepare(
      `SELECT ea.student_id, ea.status, ea.violation_count, e.max_violations
       FROM exam_attempts ea JOIN exams e ON e.id = ea.exam_id WHERE ea.id = ?`
    )
    .get(attemptId) as
    | { student_id: number; status: string; violation_count: number; max_violations: number }
    | undefined;

  if (!attempt) return res.status(404).json({ error: 'Không tìm thấy lượt thi.' });
  if (attempt.student_id !== user.id) return res.status(403).json({ error: 'Không có quyền.' });
  if (attempt.status !== 'IN_PROGRESS') {
    return res.json({ violationCount: attempt.violation_count, autoSubmitted: false });
  }

  db.prepare(`INSERT INTO violations (attempt_id, type, detail) VALUES (?, ?, ?)`).run(
    attemptId,
    type,
    detail
  );

  const nextCount = attempt.violation_count + 1;
  db.prepare(`UPDATE exam_attempts SET violation_count = ? WHERE id = ?`).run(nextCount, attemptId);

  const check = evaluateViolationThreshold(nextCount, attempt.max_violations);
  if (check.exceeded) {
    finalizeAttemptSubmission(attemptId, elapsedSeconds, true);
    writeAuditLog(
      user.id,
      user.email,
      'AUTO_SUBMIT_VIOLATION',
      'ATTEMPT',
      attemptId,
      `Tự động nộp bài do vượt ngưỡng ${attempt.max_violations} vi phạm`
    );
  }

  return res.json({
    violationCount: nextCount,
    maxViolations: attempt.max_violations,
    remaining: check.remaining,
    autoSubmitted: check.exceeded,
  });
});

apiRouter.post('/attempts/:id/submit', requireAuth, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const attemptId = Number(req.params.id);
  const elapsedSeconds = Number(req.body?.elapsedSeconds ?? 60);

  const attempt = db.prepare(`SELECT student_id, status FROM exam_attempts WHERE id = ?`).get(attemptId) as
    | { student_id: number; status: string }
    | undefined;

  if (!attempt) return res.status(404).json({ error: 'Không tìm thấy lượt thi.' });
  if (attempt.student_id !== user.id) return res.status(403).json({ error: 'Không có quyền.' });

  if (attempt.status === 'IN_PROGRESS') {
    const bulkAnswers = req.body?.answers;
    if (bulkAnswers && typeof bulkAnswers === 'object') {
      const upsert = db.prepare(
        `INSERT INTO attempt_answers (attempt_id, question_id, answer_json)
         VALUES (?, ?, ?)
         ON CONFLICT(attempt_id, question_id) DO UPDATE SET answer_json = excluded.answer_json`
      );
      for (const [qIdStr, val] of Object.entries(bulkAnswers)) {
        upsert.run(attemptId, Number(qIdStr), JSON.stringify(val));
      }
    }
    finalizeAttemptSubmission(attemptId, elapsedSeconds, false);
    writeAuditLog(user.id, user.email, 'SUBMIT_EXAM', 'ATTEMPT', attemptId, 'Học viên nộp bài thi');
  }

  const detail = buildAttemptDetail(attemptId, true);
  return res.json({ attempt: detail });
});

// ==========================================
// 5. GRADING QUEUE & MANUAL ESSAY GRADING
// ==========================================
apiRouter.get('/grading/queue', requireAuth, requireRole('ADMIN', 'TEACHER'), (_req, res) => {
  const rows = db
    .prepare(
      `SELECT ea.id, ea.exam_id as examId, e.title as examTitle, e.exam_type as examType, c.name as className,
              ea.student_id as studentId, u.name as studentName, u.email as studentEmail, u.student_code as studentCode,
              ea.status, ea.started_at as startedAt, ea.submitted_at as submittedAt, ea.duration_seconds as durationSeconds,
              e.duration_minutes as durationLimitMinutes, ea.auto_score as autoScore, ea.manual_score as manualScore,
              ea.total_score as totalScore, ea.max_score as maxScore, ea.score_10 as score10, e.pass_score as passScore,
              ea.passed, ea.violation_count as violationCount, e.max_violations as maxViolations,
              ea.auto_submitted_by_violation as autoSubmittedByViolation, ea.teacher_summary_feedback as teacherSummaryFeedback
       FROM exam_attempts ea
       JOIN exams e ON e.id = ea.exam_id
       JOIN classes c ON c.id = e.class_id
       JOIN users u ON u.id = ea.student_id
       WHERE ea.status IN ('SUBMITTED', 'GRADED', 'PUBLISHED')
       ORDER BY CASE WHEN ea.status = 'SUBMITTED' THEN 0 ELSE 1 END, ea.submitted_at DESC`
    )
    .all() as Array<Record<string, unknown>>;

  return res.json({
    attempts: rows.map((r) => ({
      ...r,
      passed: Number(r.passed) === 1,
      autoSubmittedByViolation: Number(r.autoSubmittedByViolation) === 1,
    })),
  });
});

apiRouter.post('/grading/:attemptId', requireAuth, requireRole('ADMIN', 'TEACHER'), (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const attemptId = Number(req.params.attemptId);
  const grades = Array.isArray(req.body?.grades) ? req.body.grades : [];
  const teacherSummaryFeedback = String(req.body?.teacherSummaryFeedback ?? '').trim();
  const publish = req.body?.publish !== false;

  const attempt = db
    .prepare(
      `SELECT ea.*, e.pass_score, e.title as exam_title
       FROM exam_attempts ea JOIN exams e ON e.id = ea.exam_id WHERE ea.id = ?`
    )
    .get(attemptId) as Record<string, unknown> | undefined;

  if (!attempt) return res.status(404).json({ error: 'Không tìm thấy bài thi.' });

  const updateAns = db.prepare(
    `UPDATE attempt_answers SET manual_points = ?, final_points = ?, teacher_comment = ? WHERE attempt_id = ? AND question_id = ?`
  );

  for (const g of grades as Array<{ questionId: number; points: number; comment?: string }>) {
    const q = db
      .prepare(`SELECT points FROM questions WHERE id = ? AND exam_id = ?`)
      .get(Number(g.questionId), Number(attempt.exam_id)) as { points: number } | undefined;
    if (!q) continue;
    const clampedPoints = round2(Math.max(0, Math.min(Number(q.points), Number(g.points ?? 0))));
    updateAns.run(clampedPoints, clampedPoints, String(g.comment ?? '').trim(), attemptId, Number(g.questionId));
  }

  // Recompute totals
  const allAnswers = db
    .prepare(
      `SELECT aa.auto_points, aa.manual_points, aa.final_points, q.type
       FROM attempt_answers aa JOIN questions q ON q.id = aa.question_id
       WHERE aa.attempt_id = ?`
    )
    .all(attemptId) as Array<{
    auto_points: number;
    manual_points: number | null;
    final_points: number;
    type: QuestionType;
  }>;

  let autoScore = 0;
  let manualScore = 0;
  for (const a of allAnswers) {
    if (a.type === 'ESSAY') {
      manualScore += Number(a.manual_points ?? a.final_points ?? 0);
    } else {
      autoScore += Number(a.manual_points ?? a.auto_points ?? 0);
    }
  }
  autoScore = round2(autoScore);
  manualScore = round2(manualScore);
  const totalScore = round2(autoScore + manualScore);
  const maxScore = Number(attempt.max_score) || 10;
  const score10 = round2((totalScore / maxScore) * 10);
  const passed = score10 >= Number(attempt.pass_score);
  const nextStatus = publish ? 'PUBLISHED' : 'GRADED';

  db.prepare(
    `UPDATE exam_attempts
     SET auto_score = ?, manual_score = ?, total_score = ?, score_10 = ?, passed = ?, status = ?, teacher_summary_feedback = ?
     WHERE id = ?`
  ).run(autoScore, manualScore, totalScore, score10, passed ? 1 : 0, nextStatus, teacherSummaryFeedback, attemptId);

  if (publish) {
    createNotification(
      Number(attempt.student_id),
      'Điểm bài thi đã được công bố',
      `Bài thi "${attempt.exam_title}" của bạn đã được chấm: ${score10}/10 điểm.`,
      'exams'
    );
  }

  writeAuditLog(
    user.id,
    user.email,
    publish ? 'PUBLISH_GRADE' : 'SAVE_GRADE',
    'ATTEMPT',
    attemptId,
    `Điểm: ${score10}/10`
  );

  const detail = buildAttemptDetail(attemptId, true);
  return res.json({ attempt: detail });
});

// ==========================================
// 6. ASSIGNMENTS
// ==========================================
apiRouter.get('/assignments', requireAuth, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const rows = db
    .prepare(
      `SELECT a.id, a.title, a.description, a.class_id as classId, c.name as className, c.color as classColor,
              a.teacher_id as teacherId, u.name as teacherName, a.due_at as dueAt, a.max_score as maxScore,
              a.created_at as createdAt,
              (SELECT COUNT(*) FROM assignment_submissions s WHERE s.assignment_id = a.id) as submissionCount
       FROM assignments a
       JOIN classes c ON c.id = a.class_id
       JOIN users u ON u.id = a.teacher_id
       ORDER BY a.due_at ASC`
    )
    .all() as Array<Record<string, unknown>>;

  const mySubs = db
    .prepare(
      `SELECT s.*, u.name as studentName, u.student_code as studentCode
       FROM assignment_submissions s JOIN users u ON u.id = s.student_id
       WHERE s.student_id = ?`
    )
    .all(user.id) as Array<Record<string, unknown>>;

  const subByAssign = new Map<number, Record<string, unknown>>();
  for (const s of mySubs) {
    subByAssign.set(Number(s.assignment_id), {
      id: s.id,
      assignmentId: s.assignment_id,
      studentId: s.student_id,
      studentName: s.studentName,
      studentCode: s.studentCode,
      content: s.content,
      attachmentName: s.attachment_name,
      submittedAt: s.submitted_at,
      score: s.score,
      feedback: s.feedback,
      gradedAt: s.graded_at,
    });
  }

  return res.json({
    assignments: rows.map((r) => ({
      ...r,
      mySubmission: subByAssign.get(Number(r.id)) ?? null,
    })),
  });
});

apiRouter.post('/assignments', requireAuth, requireRole('ADMIN', 'TEACHER'), (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const title = String(req.body?.title ?? '').trim();
  const description = String(req.body?.description ?? '').trim();
  const classId = Number(req.body?.classId);
  const dueAt = String(req.body?.dueAt ?? '').trim();
  const maxScore = Math.max(1, Number(req.body?.maxScore ?? 10));

  if (!title || !classId || !dueAt) {
    return res.status(400).json({ error: 'Vui lòng nhập tiêu đề, lớp học và hạn nộp.' });
  }

  const result = db
    .prepare(
      `INSERT INTO assignments (title, description, class_id, teacher_id, due_at, max_score) VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(title, description, classId, user.id, dueAt, maxScore);

  const assignmentId = Number(result.lastInsertRowid);
  writeAuditLog(user.id, user.email, 'CREATE_ASSIGNMENT', 'ASSIGNMENT', assignmentId, title);
  return res.status(201).json({ id: assignmentId });
});

apiRouter.post('/assignments/:id/submit', requireAuth, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const assignmentId = Number(req.params.id);
  const content = String(req.body?.content ?? '').trim();
  const attachmentName = String(req.body?.attachmentName ?? '').trim();

  if (content.length < 5) {
    return res.status(400).json({ error: 'Nội dung bài nộp cần tối thiểu 5 ký tự.' });
  }

  db.prepare(
    `INSERT INTO assignment_submissions (assignment_id, student_id, content, attachment_name, submitted_at)
     VALUES (?, ?, ?, ?, datetime('now'))
     ON CONFLICT(assignment_id, student_id) DO UPDATE SET
       content = excluded.content,
       attachment_name = excluded.attachment_name,
       submitted_at = datetime('now')`
  ).run(assignmentId, user.id, content, attachmentName);

  writeAuditLog(user.id, user.email, 'SUBMIT_ASSIGNMENT', 'ASSIGNMENT', assignmentId, 'Học viên nộp bài tập');
  return res.json({ ok: true });
});

apiRouter.get('/assignments/:id/submissions', requireAuth, requireRole('ADMIN', 'TEACHER'), (req, res) => {
  const assignmentId = Number(req.params.id);
  const rows = db
    .prepare(
      `SELECT s.id, s.assignment_id as assignmentId, s.student_id as studentId,
              u.name as studentName, u.student_code as studentCode, s.content,
              s.attachment_name as attachmentName, s.submitted_at as submittedAt,
              s.score, s.feedback, s.graded_at as gradedAt
       FROM assignment_submissions s
       JOIN users u ON u.id = s.student_id
       WHERE s.assignment_id = ?
       ORDER BY s.submitted_at DESC`
    )
    .all(assignmentId);

  return res.json({ submissions: rows });
});

apiRouter.post('/assignments/submissions/:subId/grade', requireAuth, requireRole('ADMIN', 'TEACHER'), (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const subId = Number(req.params.subId);
  const score = Number(req.body?.score ?? 0);
  const feedback = String(req.body?.feedback ?? '').trim();

  const sub = db
    .prepare(`SELECT s.student_id, a.title FROM assignment_submissions s JOIN assignments a ON a.id = s.assignment_id WHERE s.id = ?`)
    .get(subId) as { student_id: number; title: string } | undefined;
  if (!sub) return res.status(404).json({ error: 'Không tìm thấy bài nộp.' });

  db.prepare(
    `UPDATE assignment_submissions SET score = ?, feedback = ?, graded_at = datetime('now') WHERE id = ?`
  ).run(round2(score), feedback, subId);

  createNotification(
    sub.student_id,
    'Bài tập đã được chấm điểm',
    `Bài tập "${sub.title}" đạt ${round2(score)} điểm.`,
    'assignments'
  );
  writeAuditLog(user.id, user.email, 'GRADE_ASSIGNMENT', 'SUBMISSION', subId, `Điểm: ${score}`);

  return res.json({ ok: true });
});

// ==========================================
// 7. CALENDAR
// ==========================================
apiRouter.get('/calendar', requireAuth, (_req, res) => {
  const rows = db
    .prepare(
      `SELECT ce.id, ce.title, ce.description, ce.event_type as eventType, ce.class_id as classId,
              c.name as className, c.color as classColor, ce.start_at as startAt, ce.end_at as endAt,
              ce.location, ce.created_by as createdBy
       FROM calendar_events ce
       LEFT JOIN classes c ON c.id = ce.class_id
       ORDER BY ce.start_at ASC`
    )
    .all();

  return res.json({ events: rows });
});

apiRouter.post('/calendar', requireAuth, requireRole('ADMIN', 'TEACHER'), (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const title = String(req.body?.title ?? '').trim();
  const description = String(req.body?.description ?? '').trim();
  const eventType = String(req.body?.eventType ?? 'CLASS');
  const classId = req.body?.classId ? Number(req.body.classId) : null;
  const startAt = String(req.body?.startAt ?? '').trim();
  const endAt = String(req.body?.endAt ?? startAt).trim();
  const location = String(req.body?.location ?? '').trim();

  if (!title || !startAt) {
    return res.status(400).json({ error: 'Vui lòng nhập tiêu đề và thời gian sự kiện.' });
  }

  const result = db
    .prepare(
      `INSERT INTO calendar_events (title, description, event_type, class_id, start_at, end_at, location, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(title, description, eventType, classId, startAt, endAt, location, user.id);

  writeAuditLog(user.id, user.email, 'CREATE_EVENT', 'CALENDAR', Number(result.lastInsertRowid), title);
  return res.status(201).json({ id: Number(result.lastInsertRowid) });
});

apiRouter.delete('/calendar/:id', requireAuth, requireRole('ADMIN', 'TEACHER'), (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  db.prepare(`DELETE FROM calendar_events WHERE id = ?`).run(id);
  return res.json({ ok: true });
});

// ==========================================
// 8. STUDY GROUPS & CHAT POLLING
// ==========================================
apiRouter.get('/study-groups', requireAuth, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const rows = db
    .prepare(
      `SELECT sg.id, sg.name, sg.description, sg.class_id as classId, c.name as className,
              sg.is_private as isPrivate, sg.join_code as joinCode, sg.created_by as createdBy,
              u.name as creatorName, sg.created_at as createdAt,
              (SELECT COUNT(*) FROM study_group_members m WHERE m.group_id = sg.id) as memberCount,
              EXISTS(SELECT 1 FROM study_group_members m2 WHERE m2.group_id = sg.id AND m2.user_id = ?) as isMember
       FROM study_groups sg
       LEFT JOIN classes c ON c.id = sg.class_id
       JOIN users u ON u.id = sg.created_by
       WHERE sg.is_private = 0
          OR sg.created_by = ?
          OR EXISTS(SELECT 1 FROM study_group_members m3 WHERE m3.group_id = sg.id AND m3.user_id = ?)
          OR ? = 'ADMIN'
       ORDER BY sg.id DESC`
    )
    .all(user.id, user.id, user.id, user.role) as Array<Record<string, unknown>>;

  return res.json({
    groups: rows.map((r) => ({
      ...r,
      isPrivate: Number(r.isPrivate) === 1,
      isMember: Number(r.isMember) === 1,
    })),
  });
});

apiRouter.post('/study-groups', requireAuth, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const name = String(req.body?.name ?? '').trim();
  const description = String(req.body?.description ?? '').trim();
  const classId = req.body?.classId ? Number(req.body.classId) : null;
  const isPrivate = req.body?.isPrivate ? 1 : 0;

  if (name.length < 3) {
    return res.status(400).json({ error: 'Tên phòng học nhóm phải có ít nhất 3 ký tự.' });
  }

  const joinCode = `NAU${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  const result = db
    .prepare(
      `INSERT INTO study_groups (name, description, class_id, is_private, join_code, created_by)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(name, description, classId, isPrivate, joinCode, user.id);

  const groupId = Number(result.lastInsertRowid);
  db.prepare(`INSERT INTO study_group_members (group_id, user_id) VALUES (?, ?)`).run(groupId, user.id);
  writeAuditLog(user.id, user.email, 'CREATE_STUDY_GROUP', 'STUDY_GROUP', groupId, `${name} (${joinCode})`);

  return res.status(201).json({ id: groupId, joinCode });
});

apiRouter.post('/study-groups/join', requireAuth, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const joinCode = String(req.body?.joinCode ?? '').trim().toUpperCase();
  const groupId = req.body?.groupId ? Number(req.body.groupId) : null;

  const group = groupId
    ? (db.prepare(`SELECT id, is_private FROM study_groups WHERE id = ?`).get(groupId) as
        | { id: number; is_private: number }
        | undefined)
    : (db.prepare(`SELECT id, is_private FROM study_groups WHERE UPPER(join_code) = ?`).get(joinCode) as
        | { id: number; is_private: number }
        | undefined);

  if (!group) {
    return res.status(404).json({ error: 'Không tìm thấy phòng học với mã đã nhập.' });
  }
  if (groupId && group.is_private === 1 && !joinCode) {
    return res.status(403).json({ error: 'Phòng riêng tư yêu cầu mã tham gia.' });
  }

  db.prepare(`INSERT OR IGNORE INTO study_group_members (group_id, user_id) VALUES (?, ?)`).run(
    group.id,
    user.id
  );
  return res.json({ groupId: group.id });
});

apiRouter.get('/study-groups/:id/messages', requireAuth, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const groupId = Number(req.params.id);

  const group = db.prepare(`SELECT id, is_private FROM study_groups WHERE id = ?`).get(groupId) as
    | { id: number; is_private: number }
    | undefined;
  if (!group) return res.status(404).json({ error: 'Phòng học không tồn tại.' });

  const isMember = db
    .prepare(`SELECT 1 FROM study_group_members WHERE group_id = ? AND user_id = ?`)
    .get(groupId, user.id);
  if (group.is_private === 1 && !isMember && user.role !== 'ADMIN') {
    return res.status(403).json({ error: 'Bạn chưa tham gia phòng riêng tư này.' });
  }

  const messages = db
    .prepare(
      `SELECT sm.id, sm.group_id as groupId, sm.user_id as userId, u.name as userName, u.role as userRole,
              sm.content, sm.created_at as createdAt
       FROM study_messages sm
       JOIN users u ON u.id = sm.user_id
       WHERE sm.group_id = ?
       ORDER BY sm.id ASC
       LIMIT 100`
    )
    .all(groupId);

  return res.json({ messages });
});

apiRouter.post('/study-groups/:id/messages', requireAuth, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const groupId = Number(req.params.id);
  const content = String(req.body?.content ?? '').trim();

  if (!content) {
    return res.status(400).json({ error: 'Nội dung tin nhắn không được để trống.' });
  }

  db.prepare(`INSERT OR IGNORE INTO study_group_members (group_id, user_id) VALUES (?, ?)`).run(
    groupId,
    user.id
  );
  const result = db
    .prepare(`INSERT INTO study_messages (group_id, user_id, content) VALUES (?, ?, ?)`)
    .run(groupId, user.id, content);

  return res.status(201).json({ id: Number(result.lastInsertRowid) });
});

// ==========================================
// 9. NOTIFICATIONS
// ==========================================
apiRouter.get('/notifications', requireAuth, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  const rows = db
    .prepare(
      `SELECT id, user_id as userId, title, message, link_tab as linkTab, is_read as isRead, created_at as createdAt
       FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT 20`
    )
    .all(user.id) as Array<Record<string, unknown>>;

  return res.json({
    notifications: rows.map((r) => ({ ...r, isRead: Number(r.isRead) === 1 })),
  });
});

apiRouter.post('/notifications/read-all', requireAuth, (req: AuthedRequest, res) => {
  const user = req.authUser!;
  db.prepare(`UPDATE notifications SET is_read = 1 WHERE user_id = ?`).run(user.id);
  return res.json({ ok: true });
});

// ==========================================
// 10. ADMIN MANAGEMENT & AUDIT LOGS
// ==========================================
apiRouter.get('/admin/users', requireAuth, requireRole('ADMIN'), (_req, res) => {
  const rows = db
    .prepare(
      `SELECT id, name, email, role, student_code as studentCode, department, phone, bio, is_locked as isLocked, created_at as createdAt
       FROM users ORDER BY id ASC`
    )
    .all() as Array<Record<string, unknown>>;

  return res.json({
    users: rows.map((r) => ({ ...r, isLocked: Number(r.isLocked) === 1 })),
  });
});

apiRouter.patch('/admin/users/:id', requireAuth, requireRole('ADMIN'), (req: AuthedRequest, res) => {
  const actor = req.authUser!;
  const targetId = Number(req.params.id);
  const target = db.prepare(`SELECT id, email, role, is_locked FROM users WHERE id = ?`).get(targetId) as
    | { id: number; email: string; role: UserRole; is_locked: number }
    | undefined;

  if (!target) return res.status(404).json({ error: 'Không tìm thấy người dùng.' });

  if (typeof req.body?.isLocked === 'boolean') {
    if (targetId === actor.id && req.body.isLocked) {
      return res.status(400).json({ error: 'Không thể tự khóa tài khoản quản trị đang đăng nhập.' });
    }
    db.prepare(`UPDATE users SET is_locked = ? WHERE id = ?`).run(req.body.isLocked ? 1 : 0, targetId);
    writeAuditLog(
      actor.id,
      actor.email,
      req.body.isLocked ? 'LOCK_USER' : 'UNLOCK_USER',
      'USER',
      targetId,
      target.email
    );
  }

  if (req.body?.role && ['ADMIN', 'TEACHER', 'STUDENT'].includes(String(req.body.role))) {
    const newRole = String(req.body.role) as UserRole;
    if (targetId === actor.id && newRole !== 'ADMIN') {
      return res.status(400).json({ error: 'Không thể tự hạ quyền của chính mình.' });
    }
    db.prepare(`UPDATE users SET role = ? WHERE id = ?`).run(newRole, targetId);
    writeAuditLog(actor.id, actor.email, 'CHANGE_ROLE', 'USER', targetId, `${target.email} -> ${newRole}`);
  }

  return res.json({ ok: true });
});

apiRouter.post('/admin/users/:id/reset-password', requireAuth, requireRole('ADMIN'), (req: AuthedRequest, res) => {
  const actor = req.authUser!;
  const targetId = Number(req.params.id);
  const newPassword = String(req.body?.newPassword ?? '');

  if (newPassword.length < 6) {
    return res.status(400).json({ error: 'Mật khẩu đặt lại phải tối thiểu 6 ký tự.' });
  }

  const target = db.prepare(`SELECT email FROM users WHERE id = ?`).get(targetId) as { email: string } | undefined;
  if (!target) return res.status(404).json({ error: 'Không tìm thấy người dùng.' });

  const hash = bcrypt.hashSync(newPassword, 10);
  db.prepare(`UPDATE users SET password_hash = ? WHERE id = ?`).run(hash, targetId);
  writeAuditLog(actor.id, actor.email, 'RESET_PASSWORD', 'USER', targetId, `Đặt lại mật khẩu cho ${target.email}`);

  return res.json({ ok: true });
});

apiRouter.get('/admin/settings', requireAuth, requireRole('ADMIN'), (_req, res) => {
  return res.json({
    settings: {
      siteName: getSetting('siteName', 'NAU ExamPro — Trường Đại học Nghệ An'),
      defaultMaxViolations: Number(getSetting('defaultMaxViolations', '3')),
      defaultPassScore: Number(getSetting('defaultPassScore', '5.0')),
      allowSelfRegistration: getSetting('allowSelfRegistration', 'true') === 'true',
      requireFullscreenExam: getSetting('requireFullscreenExam', 'true') === 'true',
    },
  });
});

apiRouter.put('/admin/settings', requireAuth, requireRole('ADMIN'), (req: AuthedRequest, res) => {
  const actor = req.authUser!;
  const upsert = db.prepare(
    `INSERT INTO system_settings (key, value, updated_at) VALUES (?, ?, datetime('now'))
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`
  );

  if (req.body?.siteName) upsert.run('siteName', String(req.body.siteName).trim());
  if (req.body?.defaultMaxViolations !== undefined) {
    upsert.run('defaultMaxViolations', String(Math.max(1, Number(req.body.defaultMaxViolations))));
  }
  if (req.body?.defaultPassScore !== undefined) {
    upsert.run('defaultPassScore', String(Math.max(0, Math.min(10, Number(req.body.defaultPassScore)))));
  }
  if (typeof req.body?.allowSelfRegistration === 'boolean') {
    upsert.run('allowSelfRegistration', String(req.body.allowSelfRegistration));
  }
  if (typeof req.body?.requireFullscreenExam === 'boolean') {
    upsert.run('requireFullscreenExam', String(req.body.requireFullscreenExam));
  }

  writeAuditLog(actor.id, actor.email, 'UPDATE_SETTINGS', 'SYSTEM', 'settings', 'Cập nhật cấu hình hệ thống');
  return res.json({ ok: true });
});

apiRouter.get('/admin/audit-logs', requireAuth, requireRole('ADMIN'), (_req, res) => {
  const logs = db
    .prepare(
      `SELECT id, actor_id as actorId, actor_email as actorEmail, action, target_type as targetType,
              target_id as targetId, details, created_at as createdAt
       FROM audit_logs ORDER BY id DESC LIMIT 100`
    )
    .all();

  return res.json({ logs });
});
