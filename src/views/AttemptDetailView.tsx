import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Eye,
  MessageSquareText,
  Printer,
  XCircle,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { apiRequest, formatViDateTime } from '../lib/api';
import { formatDurationSeconds } from '../lib/examEngine';
import type { AttemptDTO, ExamType, QuestionType } from '../types';

const EXAM_TYPE_LABELS: Record<ExamType, string> = {
  MCQ: 'Trắc nghiệm',
  ESSAY: 'Tự luận',
  MIXED: 'Hỗn hợp (Trắc nghiệm & Tự luận)',
};

const QUESTION_TYPE_LABELS: Record<QuestionType, string> = {
  SINGLE_CHOICE: 'Một đáp án',
  MULTI_CHOICE: 'Nhiều đáp án',
  TRUE_FALSE: 'Đúng / Sai',
  ESSAY: 'Tự luận',
};

export function AttemptDetailView({
  attemptId,
  onBack,
}: {
  attemptId: number;
  onBack: () => void;
}) {
  const [attempt, setAttempt] = useState<AttemptDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [printPreview, setPrintPreview] = useState(false);

  useEffect(() => {
    setLoading(true);
    apiRequest<{ attempt: AttemptDTO }>(`/api/attempts/${attemptId}`)
      .then((res) => setAttempt(res.attempt))
      .finally(() => setLoading(false));
  }, [attemptId]);

  if (loading || !attempt) {
    return (
      <div className="py-12 text-center text-sm text-slate-500">
        Đang tải chi tiết bài làm...
      </div>
    );
  }

  const answerMap = new Map((attempt.answers ?? []).map((a) => [a.questionId, a]));
  const printedAt = formatViDateTime(new Date().toISOString());
  const questionCount = attempt.questions?.length ?? 0;

  return (
    <div className="space-y-4">
      {/* Top Action Toolbar (Hidden in Print) */}
      <div
        className={`flex flex-wrap items-center justify-between gap-3 print:hidden ${
          printPreview ? 'mx-auto max-w-[210mm]' : ''
        }`}
      >
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap min-h-[40px]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Quay lại danh sách</span>
        </button>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setPrintPreview((v) => !v)}
            className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap min-h-[40px] ${
              printPreview
                ? 'border-[#B11116] bg-[#FEF2F2] text-[#B11116]'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Eye className="h-4 w-4" aria-hidden="true" />
            <span>{printPreview ? 'Thoát xem mẫu in' : 'Xem mẫu in A4'}</span>
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 rounded-lg bg-[#B11116] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#8F0D12] whitespace-nowrap min-h-[40px]"
          >
            <Printer className="h-4 w-4" aria-hidden="true" />
            <span>In kết quả bài thi</span>
          </button>
        </div>
      </div>

      <div
        className={`space-y-6 ${
          printPreview
            ? 'mx-auto max-w-[210mm] rounded-xl border border-slate-300 bg-white p-8 shadow-lg print:max-w-none print:border-0 print:p-0 print:shadow-none'
            : ''
        }`}
      >

      {/* Official NAU Header (Visible in Print Preview & Print Media) */}
      <header
        className={`${printPreview ? 'block' : 'hidden print:block'} border-b-2 border-[#B11116] pb-4 print-avoid-break`}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <img
              src="/assets/aistudio/logo_2fa3994d.png"
              alt="Logo Trường Đại học Nghệ An"
              className="h-12 w-auto object-contain"
              referrerPolicy="no-referrer"
            />
            <div>
              <p className="text-xs font-bold tracking-wide text-[#B11116]">
                TRƯỜNG ĐẠI HỌC NGHỆ AN
              </p>
              <p className="font-display text-sm font-bold text-slate-900">
                HỆ THỐNG KHẢO THÍ TRỰC TUYẾN NAU EXAMPRO
              </p>
              <p className="text-[11px] text-slate-500">
                Độc lập - Tự do - Hạnh phúc
              </p>
            </div>
          </div>

          <div className="text-right text-xs">
            <p className="font-display text-sm font-extrabold text-[#B11116]">
              PHIẾU KẾT QUẢ BÀI THI
            </p>
            <p className="mt-1 font-mono-num text-slate-600">Mã lượt thi: #{attempt.id}</p>
            <p className="font-mono-num text-slate-500">Ngày in: {printedAt}</p>
          </div>
        </div>
      </header>

      {/* Candidate Profile & Complete Exam Metadata */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 print:border-slate-300 print-avoid-break">
        <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">
              {attempt.classCode ? `${attempt.classCode} — ` : ''}
              {attempt.className}
              {attempt.semester ? ` · ${attempt.semester}` : ''}
            </p>
            <h2 className="mt-1 font-display text-xl font-bold text-slate-900">
              {attempt.examTitle}
            </h2>
            {attempt.examDescription && (
              <p className="mt-1 text-xs text-slate-600">{attempt.examDescription}</p>
            )}
          </div>

          <div className="flex items-center gap-6 shrink-0">
            <div className="text-right">
              <p className="text-xs text-slate-500">Điểm tổng kết (thang 10)</p>
              <p className="text-3xl font-extrabold text-[#B11116]">
                {attempt.status === 'SUBMITTED' ? (
                  <span className="font-display text-2xl">Chờ chấm</span>
                ) : (
                  <span className="font-mono-num">{attempt.score10.toFixed(2)}/10</span>
                )}
              </p>
            </div>
            <div className="text-right text-xs">
              {attempt.status === 'SUBMITTED' ? (
                <span className="inline-flex items-center gap-1 font-semibold text-amber-700">
                  <Clock className="h-4 w-4" aria-hidden="true" /> Đang chờ giảng viên chấm tự luận
                </span>
              ) : attempt.passed ? (
                <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" /> Đạt chuẩn (≥ {attempt.passScore})
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 font-semibold text-[#B11116]">
                  <XCircle className="h-4 w-4" aria-hidden="true" /> Chưa đạt (&lt; {attempt.passScore})
                </span>
              )}
              <p className="mt-1 font-mono-num text-slate-500">
                Tổng điểm thô: {attempt.totalScore}/{attempt.maxScore} · Vi phạm: {attempt.violationCount}/{attempt.maxViolations}
              </p>
            </div>
          </div>
        </div>

        {/* Two-column Candidate Profile & Exam Information */}
        <div className="mt-5 grid gap-6 md:grid-cols-2">
          <div>
            <h3 className="text-xs font-bold tracking-wide text-[#B11116]">
              Hồ sơ ứng viên dự thi
            </h3>
            <dl className="mt-2.5 divide-y divide-slate-100 rounded-lg border border-slate-200 bg-slate-50/50 text-xs print:bg-white">
              <div className="flex justify-between gap-4 px-3.5 py-2">
                <dt className="text-slate-500">Họ và tên</dt>
                <dd className="font-semibold text-slate-900 text-right">{attempt.studentName}</dd>
              </div>
              <div className="flex justify-between gap-4 px-3.5 py-2">
                <dt className="text-slate-500">Mã sinh viên / Ứng viên</dt>
                <dd className="font-mono-num font-semibold text-slate-900 text-right">
                  {attempt.studentCode || 'Chưa cập nhật'}
                </dd>
              </div>
              <div className="flex justify-between gap-4 px-3.5 py-2">
                <dt className="text-slate-500">Email</dt>
                <dd className="font-mono-num text-slate-800 text-right">{attempt.studentEmail}</dd>
              </div>
              <div className="flex justify-between gap-4 px-3.5 py-2">
                <dt className="text-slate-500">Khoa / Đơn vị</dt>
                <dd className="text-slate-800 text-right">
                  {attempt.studentDepartment || 'Chưa cập nhật'}
                </dd>
              </div>
              <div className="flex justify-between gap-4 px-3.5 py-2">
                <dt className="text-slate-500">Số điện thoại</dt>
                <dd className="font-mono-num text-slate-800 text-right">
                  {attempt.studentPhone || 'Chưa cập nhật'}
                </dd>
              </div>
            </dl>
          </div>

          <div>
            <h3 className="text-xs font-bold tracking-wide text-[#B11116]">
              Thông tin chi tiết bài thi
            </h3>
            <dl className="mt-2.5 divide-y divide-slate-100 rounded-lg border border-slate-200 bg-slate-50/50 text-xs print:bg-white">
              <div className="flex justify-between gap-4 px-3.5 py-2">
                <dt className="text-slate-500">Hình thức & Số câu</dt>
                <dd className="font-semibold text-slate-900 text-right">
                  {EXAM_TYPE_LABELS[attempt.examType] || attempt.examType} · {questionCount} câu
                </dd>
              </div>
              <div className="flex justify-between gap-4 px-3.5 py-2">
                <dt className="text-slate-500">Giảng viên phụ trách</dt>
                <dd className="font-semibold text-slate-900 text-right">
                  {attempt.teacherName || 'Giảng viên bộ môn'}
                </dd>
              </div>
              <div className="flex justify-between gap-4 px-3.5 py-2">
                <dt className="text-slate-500">Bắt đầu · Nộp bài</dt>
                <dd className="font-mono-num text-slate-800 text-right">
                  {formatViDateTime(attempt.startedAt)} → {formatViDateTime(attempt.submittedAt)}
                </dd>
              </div>
              <div className="flex justify-between gap-4 px-3.5 py-2">
                <dt className="text-slate-500">Thời gian làm bài</dt>
                <dd className="font-mono-num text-slate-800 text-right">
                  {formatDurationSeconds(attempt.durationSeconds)} / {attempt.durationLimitMinutes} phút
                </dd>
              </div>
              <div className="flex justify-between gap-4 px-3.5 py-2">
                <dt className="text-slate-500">Điểm thành phần</dt>
                <dd className="font-mono-num font-semibold text-slate-900 text-right">
                  Trắc nghiệm {attempt.autoScore} · Tự luận {attempt.manualScore}
                  {attempt.autoSubmittedByViolation ? ' · Tự nộp do vi phạm' : ''}
                </dd>
              </div>
            </dl>
          </div>
        </div>

        {attempt.teacherSummaryFeedback && (
          <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700 print:bg-white">
            <p className="text-xs font-bold text-slate-900">Nhận xét chung của giảng viên:</p>
            <p className="mt-1">{attempt.teacherSummaryFeedback}</p>
          </div>
        )}
      </section>

      {/* Violations Log if any */}
      {(attempt.violations?.length ?? 0) > 0 && (
        <section className="rounded-xl border border-red-200 bg-[#FEF2F2] p-5 print-avoid-break">
          <div className="flex items-center gap-2 text-sm font-bold text-[#991B1B]">
            <AlertTriangle className="h-4 w-4" aria-hidden="true" />
            <span>Nhật ký vi phạm chống gian lận ({attempt.violations?.length})</span>
          </div>
          <ul className="mt-3 space-y-1.5 text-xs text-[#7F1D1D]">
            {attempt.violations?.map((v) => (
              <li key={v.id}>
                <span className="font-mono-num font-semibold">{formatViDateTime(v.createdAt)}</span> —{' '}
                {v.detail || v.type}
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Per-question review */}
      <section className="space-y-4">
        <h3 className="font-display text-sm font-bold text-slate-900">
          Chi tiết bài làm ({questionCount} câu hỏi)
        </h3>
        {(attempt.questions ?? []).map((q, idx) => {
          const ans = answerMap.get(q.id);
          const studentVal = ans?.answer;
          return (
            <div key={q.id} className="rounded-xl border border-slate-200 bg-white p-5 print:border-slate-300 print-avoid-break">
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs font-bold text-[#B11116]">
                  Câu {idx + 1} · {QUESTION_TYPE_LABELS[q.type] || q.type}
                </span>
                <span className="font-mono-num text-xs font-bold text-slate-800">
                  {ans ? ans.finalPoints : 0} / {q.points} điểm
                </span>
              </div>
              <p className="mt-2 text-sm font-semibold text-slate-900">{q.prompt}</p>

              {q.type === 'ESSAY' ? (
                <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm text-slate-800 whitespace-pre-wrap print:bg-white">
                  {typeof studentVal === 'string' && studentVal.trim()
                    ? studentVal
                    : 'Học viên bỏ trống câu trả lời.'}
                </div>
              ) : (
                <div className="mt-3 space-y-1.5">
                  {q.options.map((opt) => {
                    const picked = Array.isArray(studentVal)
                      ? studentVal.includes(opt.id)
                      : studentVal === opt.id;
                    const isCorrect = Array.isArray(q.correctAnswer)
                      ? q.correctAnswer.includes(opt.id)
                      : q.correctAnswer === opt.id;
                    return (
                      <div
                        key={opt.id}
                        className={`flex items-center justify-between rounded-lg border px-3 py-2 text-xs ${
                          isCorrect
                            ? 'border-emerald-300 bg-emerald-50 text-emerald-900 font-semibold'
                            : picked
                              ? 'border-red-300 bg-[#FEF2F2] text-[#991B1B]'
                              : 'border-slate-100 text-slate-600'
                        }`}
                      >
                        <span>{opt.text}</span>
                        <span className="font-semibold">
                          {picked ? 'Thí sinh chọn' : ''} {isCorrect ? '· Đáp án đúng' : ''}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}

              {q.explanation && (
                <p className="mt-2.5 text-xs text-slate-600">
                  <span className="font-semibold text-slate-800">Giải thích: </span>
                  {q.explanation}
                </p>
              )}

              {ans?.teacherComment && (
                <div className="mt-3 flex items-start gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700 print:bg-white">
                  <MessageSquareText className="mt-0.5 h-4 w-4 shrink-0 text-[#B11116]" aria-hidden="true" />
                  <div>
                    <span className="font-bold">Nhận xét giảng viên: </span>
                    {ans.teacherComment}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </section>

      {/* Signature Block (Visible in Print Preview & Print Media) */}
      <footer
        className={`${printPreview ? 'grid' : 'hidden print:grid'} grid-cols-2 gap-8 border-t border-slate-300 pt-6 text-center text-xs text-slate-700 print-avoid-break`}
      >
        <div>
          <p className="font-bold text-slate-900">THÍ SINH DỰ THI</p>
          <p className="mt-1 text-[11px] text-slate-500">(Ký và ghi rõ họ tên)</p>
          <p className="mt-14 font-semibold text-slate-900">{attempt.studentName}</p>
        </div>
        <div>
          <p className="font-bold text-slate-900">GIẢNG VIÊN / HỘI ĐỒNG CHẤM THI</p>
          <p className="mt-1 text-[11px] text-slate-500">(Ký và xác nhận kết quả)</p>
          <p className="mt-14 font-semibold text-slate-900">
            {attempt.teacherName || 'Giảng viên bộ môn'}
          </p>
        </div>
      </footer>
      </div>
    </div>
  );
}
