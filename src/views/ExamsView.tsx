import { CheckCircle2, Clock, Eye, EyeOff, Plus, Play, Trash2, X } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { apiRequest, formatViDateTime } from '../lib/api';
import { formatDurationSeconds } from '../lib/examEngine';
import type {
  AttemptDTO,
  ClassItem,
  ExamSummary,
  ExamType,
  QuestionOption,
  QuestionType,
  UserDTO,
} from '../types';

interface ExamsViewProps {
  user: UserDTO;
  onStartAttempt: (attemptId: number) => void;
  onViewAttempt: (attemptId: number) => void;
}

interface DraftQuestion {
  type: QuestionType;
  prompt: string;
  options: QuestionOption[];
  correctAnswer: string | string[];
  points: number;
  explanation: string;
}

const EXAM_TYPE_LABELS: Record<ExamType, string> = {
  MCQ: 'Trắc nghiệm',
  ESSAY: 'Tự luận',
  MIXED: 'Hỗn hợp',
};

const ATTEMPT_STATUS_LABELS: Record<string, string> = {
  SUBMITTED: 'Chờ chấm tự luận',
  GRADED: 'Đã chấm (chờ công bố)',
  PUBLISHED: 'Đã công bố điểm',
};

export function ExamsView({ user, onStartAttempt, onViewAttempt }: ExamsViewProps) {
  const [subTab, setSubTab] = useState<'catalog' | 'history'>('catalog');
  const [filterType, setFilterType] = useState<'ALL' | ExamType>('ALL');
  const [exams, setExams] = useState<ExamSummary[]>([]);
  const [attempts, setAttempts] = useState<AttemptDTO[]>([]);
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [startingExamId, setStartingExamId] = useState<number | null>(null);

  // Create Exam Modal State
  const [showCreate, setShowCreate] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [classId, setClassId] = useState<number>(0);
  const [examType, setExamType] = useState<ExamType>('MIXED');
  const [durationMinutes, setDurationMinutes] = useState(30);
  const [passScore, setPassScore] = useState(5);
  const [maxAttempts, setMaxAttempts] = useState(2);
  const [maxViolations, setMaxViolations] = useState(3);
  const [shuffleQuestions, setShuffleQuestions] = useState(true);
  const [shuffleOptions, setShuffleOptions] = useState(true);
  const [questions, setQuestions] = useState<DraftQuestion[]>([
    {
      type: 'SINGLE_CHOICE',
      prompt: '',
      options: [
        { id: 'a', text: '' },
        { id: 'b', text: '' },
        { id: 'c', text: '' },
        { id: 'd', text: '' },
      ],
      correctAnswer: 'a',
      points: 2,
      explanation: '',
    },
  ]);
  const [savingExam, setSavingExam] = useState(false);
  const [createError, setCreateError] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [exRes, attRes, clsRes] = await Promise.all([
        apiRequest<{ exams: ExamSummary[] }>('/api/exams'),
        apiRequest<{ attempts: AttemptDTO[] }>('/api/attempts'),
        apiRequest<{ classes: ClassItem[] }>('/api/classes'),
      ]);
      setExams(exRes.exams);
      setAttempts(attRes.attempts);
      setClasses(clsRes.classes);
      setClassId((prev) =>
        clsRes.classes.length > 0 && (prev === 0 || !clsRes.classes.some((c) => c.id === prev))
          ? clsRes.classes[0].id
          : prev
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tải danh sách đề thi.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleStartExam(examId: number) {
    setActionError('');
    setStartingExamId(examId);
    try {
      const res = await apiRequest<{ attemptId: number }>(`/api/exams/${examId}/start`, {
        method: 'POST',
      });
      onStartAttempt(res.attemptId);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Không thể bắt đầu làm bài.');
    } finally {
      setStartingExamId(null);
    }
  }

  async function handleTogglePublish(examId: number) {
    try {
      await apiRequest(`/api/exams/${examId}/toggle-publish`, { method: 'POST' });
      await loadData();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Không thể đổi trạng thái đề thi.');
    }
  }

  function addDraftQuestion(type: QuestionType) {
    const baseOpts: QuestionOption[] =
      type === 'TRUE_FALSE'
        ? [
            { id: 'true', text: 'Đúng' },
            { id: 'false', text: 'Sai' },
          ]
        : type === 'ESSAY'
          ? []
          : [
              { id: 'a', text: '' },
              { id: 'b', text: '' },
              { id: 'c', text: '' },
              { id: 'd', text: '' },
            ];
    setQuestions((prev) => [
      ...prev,
      {
        type,
        prompt: '',
        options: baseOpts,
        correctAnswer: type === 'MULTI_CHOICE' ? ['a'] : type === 'TRUE_FALSE' ? 'true' : type === 'ESSAY' ? '' : 'a',
        points: type === 'ESSAY' ? 4 : 2,
        explanation: '',
      },
    ]);
  }

  function openCreateModal() {
    setCreateError('');
    if (classes.length > 0 && (classId === 0 || !classes.some((c) => c.id === classId))) {
      setClassId(classes[0].id);
    }
    setShowCreate(true);
  }

  async function handleCreateExam(e: FormEvent) {
    e.preventDefault();
    setCreateError('');
    const effectiveClassId = classId || (classes.length > 0 ? classes[0].id : 0);
    if (!title.trim()) {
      setCreateError('Vui lòng nhập tiêu đề đề thi.');
      return;
    }
    if (!effectiveClassId) {
      setCreateError('Vui lòng tạo ít nhất 1 lớp học phần trước khi tạo đề thi.');
      return;
    }
    for (let i = 0; i < questions.length; i += 1) {
      const q = questions[i];
      if (!q.prompt.trim()) {
        setCreateError(`Câu hỏi số ${i + 1} chưa có nội dung.`);
        return;
      }
      if (q.type !== 'ESSAY') {
        if (q.options.some((opt) => !opt.text.trim())) {
          setCreateError(`Câu hỏi số ${i + 1} còn phương án bị bỏ trống.`);
          return;
        }
        if (
          q.type === 'MULTI_CHOICE' &&
          (!Array.isArray(q.correctAnswer) || q.correctAnswer.length === 0)
        ) {
          setCreateError(`Câu hỏi số ${i + 1} cần chọn ít nhất 1 đáp án đúng.`);
          return;
        }
      }
    }

    setSavingExam(true);
    try {
      await apiRequest('/api/exams', {
        method: 'POST',
        body: JSON.stringify({
          title: title.trim(),
          description: description.trim(),
          classId: effectiveClassId,
          examType,
          durationMinutes,
          passScore,
          maxAttempts,
          maxViolations,
          shuffleQuestions,
          shuffleOptions,
          isPublished: true,
          questions,
        }),
      });
      setShowCreate(false);
      setTitle('');
      setDescription('');
      setQuestions([
        {
          type: 'SINGLE_CHOICE',
          prompt: '',
          options: [
            { id: 'a', text: '' },
            { id: 'b', text: '' },
            { id: 'c', text: '' },
            { id: 'd', text: '' },
          ],
          correctAnswer: 'a',
          points: 2,
          explanation: '',
        },
      ]);
      await loadData();
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : 'Không thể tạo đề thi.');
    } finally {
      setSavingExam(false);
    }
  }

  const filteredExams = exams.filter((e) => filterType === 'ALL' || e.examType === filterType);

  return (
    <div className="space-y-6">
      {/* Top Toolbar */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="inline-flex rounded-lg bg-slate-100 p-1 self-start">
          <button
            type="button"
            onClick={() => setSubTab('catalog')}
            className={`rounded-md px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap min-h-[40px] ${
              subTab === 'catalog'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Danh sách đề thi ({exams.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('history')}
            className={`rounded-md px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap min-h-[40px] ${
              subTab === 'history'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Lịch sử bài thi ({attempts.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {subTab === 'catalog' && (
            <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1">
              {(['ALL', 'MCQ', 'MIXED', 'ESSAY'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setFilterType(t)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    filterType === t
                      ? 'bg-[#FEF2F2] text-[#B11116] font-semibold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {t === 'ALL' ? 'Tất cả' : EXAM_TYPE_LABELS[t]}
                </button>
              ))}
            </div>
          )}

          {user.role !== 'STUDENT' && (
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-2 rounded-lg bg-[#B11116] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#8F0D12] whitespace-nowrap min-h-[44px]"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Tạo đề thi mới</span>
            </button>
          )}
        </div>
      </div>

      {(error || actionError) && (
        <div role="alert" className="rounded-lg border border-red-200 bg-[#FEF2F2] px-4 py-3 text-sm text-[#991B1B]">
          {error || actionError}
        </div>
      )}

      {loading ? (
        <div className="grid gap-4 md:grid-cols-2">
          {[1, 2].map((n) => (
            <div key={n} className="h-48 animate-pulse rounded-xl border border-slate-200 bg-white" />
          ))}
        </div>
      ) : subTab === 'catalog' ? (
        filteredExams.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
            <p className="text-sm font-medium text-slate-700">Chưa có đề thi phù hợp với bộ lọc.</p>
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {filteredExams.map((exam) => {
              const attemptsLeft = Math.max(0, exam.maxAttempts - exam.myAttemptsCount);
              return (
                <article
                  key={exam.id}
                  className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6 transition-colors hover:border-slate-300"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                      <span className="truncate font-medium text-slate-700">
                        {exam.className} · {EXAM_TYPE_LABELS[exam.examType]}
                      </span>
                      <span className="shrink-0 font-mono-num">
                        {exam.isPublished ? 'Đang mở' : 'Bản nháp'}
                      </span>
                    </div>

                    <h3 className="mt-2 font-display text-lg font-bold text-slate-900">
                      {exam.title}
                    </h3>
                    <p className="mt-1.5 line-clamp-2 text-sm text-slate-600">
                      {exam.description || 'Đề kiểm tra đánh giá năng lực học phần.'}
                    </p>

                    <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 font-mono-num">
                      <span>{exam.durationMinutes} phút</span>
                      <span>·</span>
                      <span>{exam.questionCount} câu ({exam.totalPoints} điểm)</span>
                      <span>·</span>
                      <span>Điểm đạt: {exam.passScore}/10</span>
                    </div>
                  </div>

                  <div className="mt-5 flex items-center justify-between gap-3 border-t border-slate-100 pt-4">
                    <div className="text-xs text-slate-600">
                      {user.role === 'STUDENT' ? (
                        <>
                          Đã thi:{' '}
                          <strong className="font-mono-num text-slate-900">
                            {exam.myAttemptsCount}/{exam.maxAttempts}
                          </strong>
                          {exam.myBestScore10 !== null && (
                            <span className="ml-2 font-mono-num font-bold text-[#B11116]">
                              · Cao nhất {exam.myBestScore10.toFixed(1)}/10
                            </span>
                          )}
                        </>
                      ) : (
                        <span>
                          Giảng viên: <strong className="text-slate-900">{exam.teacherName}</strong>
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {user.role !== 'STUDENT' && (
                        <button
                          type="button"
                          onClick={() => handleTogglePublish(exam.id)}
                          aria-label={exam.isPublished ? `Ẩn đề ${exam.title}` : `Phát hành đề ${exam.title}`}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 min-h-[40px]"
                        >
                          {exam.isPublished ? (
                            <>
                              <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Ẩn</span>
                            </>
                          ) : (
                            <>
                              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Mở</span>
                            </>
                          )}
                        </button>
                      )}

                      <button
                        type="button"
                        disabled={
                          startingExamId === exam.id ||
                          (user.role === 'STUDENT' && attemptsLeft === 0)
                        }
                        onClick={() => handleStartExam(exam.id)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#B11116] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#8F0D12] disabled:bg-slate-300 whitespace-nowrap min-h-[40px]"
                      >
                        <Play className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>
                          {startingExamId === exam.id
                            ? 'Đang mở...'
                            : user.role === 'STUDENT' && attemptsLeft === 0
                              ? 'Hết lượt thi'
                              : 'Làm bài thi'}
                        </span>
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )
      ) : (
        /* History Tab */
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          {attempts.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              Chưa có lượt thi nào được ghi nhận.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="px-4 py-3">Đề thi</th>
                    {user.role !== 'STUDENT' && <th className="px-4 py-3">Học viên</th>}
                    <th className="px-4 py-3">Trạng thái</th>
                    <th className="px-4 py-3 text-right">Điểm (10)</th>
                    <th className="px-4 py-3 text-right">Thời gian</th>
                    <th className="px-4 py-3 text-right">Vi phạm</th>
                    <th className="px-4 py-3 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {attempts.map((a) => (
                    <tr key={a.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900">{a.examTitle}</p>
                        <p className="text-xs text-slate-500">
                          {a.className} · {formatViDateTime(a.submittedAt)}
                        </p>
                      </td>
                      {user.role !== 'STUDENT' && (
                        <td className="px-4 py-3">
                          <p className="font-medium text-slate-900">{a.studentName}</p>
                          <p className="text-xs text-slate-500">{a.studentCode || a.studentEmail}</p>
                        </td>
                      )}
                      <td className="px-4 py-3 text-xs">
                        <span
                          className={`inline-flex items-center gap-1 font-semibold ${
                            a.status === 'PUBLISHED'
                              ? a.passed
                                ? 'text-emerald-700'
                                : 'text-[#B11116]'
                              : 'text-amber-700'
                          }`}
                        >
                          {a.status === 'PUBLISHED' ? (
                            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          ) : (
                            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                          {ATTEMPT_STATUS_LABELS[a.status] || a.status}
                          {a.status === 'PUBLISHED' && (a.passed ? ' · Đạt' : ' · Chưa đạt')}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-mono-num font-bold text-slate-900">
                        {a.status === 'SUBMITTED' ? 'Chờ chấm' : a.score10.toFixed(2)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono-num text-xs text-slate-600">
                        {formatDurationSeconds(a.durationSeconds)}
                      </td>
                      <td className="px-4 py-3 text-right font-mono-num text-xs">
                        <span className={a.violationCount > 0 ? 'font-bold text-[#B11116]' : 'text-slate-500'}>
                          {a.violationCount}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => onViewAttempt(a.id)}
                          className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-[#B11116]/40 hover:text-[#B11116] whitespace-nowrap"
                        >
                          Xem chi tiết
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Create Exam Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 overflow-y-auto" role="dialog" aria-modal="true">
          <div className="my-8 w-full max-w-3xl rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-200 pb-4">
              <div>
                <h3 className="font-display text-lg font-bold text-slate-900">Tạo đề thi mới</h3>
                <p className="text-xs text-slate-500">Hỗ trợ 4 loại câu hỏi, trộn đề và giới hạn chống gian lận</p>
              </div>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                aria-label="Đóng cửa sổ tạo đề thi"
                className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCreateExam} className="mt-5 space-y-5">
              {createError && (
                <div role="alert" className="rounded-lg border border-red-200 bg-[#FEF2F2] px-4 py-3 text-xs font-semibold text-[#991B1B]">
                  {createError}
                </div>
              )}
              {classes.length === 0 && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-800">
                  Hiện chưa có lớp học phần nào. Vui lòng vào mục Lớp học để tạo lớp trước khi phát hành đề thi.
                </div>
              )}
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700">Tiêu đề đề thi</label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Ví dụ: Kiểm tra cuối kỳ Cấu trúc Dữ liệu"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#B11116] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Lớp học phần</label>
                  <select
                    value={classId}
                    onChange={(e) => setClassId(Number(e.target.value))}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#B11116] focus:outline-none"
                  >
                    {classes.length === 0 ? (
                      <option value={0}>Chưa có lớp học phần</option>
                    ) : (
                      classes.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.code} — {c.name}
                        </option>
                      ))
                    )}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Hình thức đề</label>
                  <select
                    value={examType}
                    onChange={(e) => setExamType(e.target.value as ExamType)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#B11116] focus:outline-none"
                  >
                    <option value="MIXED">Hỗn hợp (Trắc nghiệm + Tự luận)</option>
                    <option value="MCQ">Trắc nghiệm hoàn toàn</option>
                    <option value="ESSAY">Tự luận hoàn toàn</option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700">Mô tả / Hướng dẫn</label>
                  <input
                    type="text"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Nội dung trọng tâm hoặc lưu ý cho học viên"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#B11116] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Thời gian (phút)</label>
                  <input
                    type="number"
                    min={5}
                    value={durationMinutes}
                    onChange={(e) => setDurationMinutes(Number(e.target.value))}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Điểm đạt (/10)</label>
                  <input
                    type="number"
                    step="0.5"
                    min={0}
                    max={10}
                    value={passScore}
                    onChange={(e) => setPassScore(Number(e.target.value))}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Số lượt thi</label>
                  <input
                    type="number"
                    min={1}
                    value={maxAttempts}
                    onChange={(e) => setMaxAttempts(Number(e.target.value))}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Ngưỡng vi phạm</label>
                  <input
                    type="number"
                    min={1}
                    value={maxViolations}
                    onChange={(e) => setMaxViolations(Number(e.target.value))}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-num"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-6 text-xs font-medium text-slate-700">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={shuffleQuestions}
                    onChange={(e) => setShuffleQuestions(e.target.checked)}
                    className="h-4 w-4 accent-[#B11116]"
                  />
                  Trộn thứ tự câu hỏi
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={shuffleOptions}
                    onChange={(e) => setShuffleOptions(e.target.checked)}
                    className="h-4 w-4 accent-[#B11116]"
                  />
                  Trộn thứ tự đáp án
                </label>
              </div>

              {/* Questions Builder */}
              <div className="space-y-4 border-t border-slate-200 pt-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-bold text-slate-900">
                    Ngân hàng câu hỏi trong đề ({questions.length} câu)
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => addDraftQuestion('SINGLE_CHOICE')}
                      className="rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      + Một đáp án
                    </button>
                    <button
                      type="button"
                      onClick={() => addDraftQuestion('MULTI_CHOICE')}
                      className="rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      + Nhiều đáp án
                    </button>
                    <button
                      type="button"
                      onClick={() => addDraftQuestion('TRUE_FALSE')}
                      className="rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      + Đúng/Sai
                    </button>
                    <button
                      type="button"
                      onClick={() => addDraftQuestion('ESSAY')}
                      className="rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      + Tự luận
                    </button>
                  </div>
                </div>

                {questions.map((q, qIdx) => (
                  <div key={qIdx} className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-xs font-bold text-[#B11116]">
                        Câu {qIdx + 1} ·{' '}
                        {q.type === 'SINGLE_CHOICE'
                          ? 'Một đáp án'
                          : q.type === 'MULTI_CHOICE'
                            ? 'Nhiều đáp án'
                            : q.type === 'TRUE_FALSE'
                              ? 'Đúng / Sai'
                              : 'Tự luận'}
                      </span>
                      <div className="flex items-center gap-2">
                        <label className="text-xs text-slate-600">
                          Điểm:
                          <input
                            type="number"
                            step="0.5"
                            min={0.5}
                            value={q.points}
                            onChange={(e) => {
                              const pts = Number(e.target.value);
                              setQuestions((prev) =>
                                prev.map((item, idx) => (idx === qIdx ? { ...item, points: pts } : item))
                              );
                            }}
                            className="ml-1.5 w-16 rounded border border-slate-300 bg-white px-2 py-1 text-xs font-mono-num"
                          />
                        </label>
                        {questions.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setQuestions((prev) => prev.filter((_, idx) => idx !== qIdx))
                            }
                            aria-label={`Xóa câu ${qIdx + 1}`}
                            className="rounded p-1.5 text-slate-500 hover:bg-red-50 hover:text-[#B11116]"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </div>

                    <textarea
                      required
                      rows={2}
                      value={q.prompt}
                      onChange={(e) => {
                        const val = e.target.value;
                        setQuestions((prev) =>
                          prev.map((item, idx) => (idx === qIdx ? { ...item, prompt: val } : item))
                        );
                      }}
                      placeholder="Nhập nội dung câu hỏi..."
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    />

                    {q.type !== 'ESSAY' && (
                      <div className="grid gap-2 sm:grid-cols-2">
                        {q.options.map((opt, optIdx) => {
                          const isChecked = Array.isArray(q.correctAnswer)
                            ? q.correctAnswer.includes(opt.id)
                            : q.correctAnswer === opt.id;
                          return (
                            <div key={opt.id} className="flex items-center gap-2">
                              <input
                                type={q.type === 'MULTI_CHOICE' ? 'checkbox' : 'radio'}
                                name={`correct-${qIdx}`}
                                checked={isChecked}
                                onChange={() => {
                                  setQuestions((prev) =>
                                    prev.map((item, idx) => {
                                      if (idx !== qIdx) return item;
                                      if (item.type === 'MULTI_CHOICE') {
                                        const cur = Array.isArray(item.correctAnswer)
                                          ? item.correctAnswer
                                          : [];
                                        const next = cur.includes(opt.id)
                                          ? cur.filter((x) => x !== opt.id)
                                          : [...cur, opt.id];
                                        return { ...item, correctAnswer: next };
                                      }
                                      return { ...item, correctAnswer: opt.id };
                                    })
                                  );
                                }}
                                className="h-4 w-4 accent-[#B11116]"
                                aria-label={`Đáp án đúng ${opt.id}`}
                              />
                              <input
                                type="text"
                                required
                                disabled={q.type === 'TRUE_FALSE'}
                                value={opt.text}
                                onChange={(e) => {
                                  const txt = e.target.value;
                                  setQuestions((prev) =>
                                    prev.map((item, idx) =>
                                      idx === qIdx
                                        ? {
                                            ...item,
                                            options: item.options.map((o, oi) =>
                                              oi === optIdx ? { ...o, text: txt } : o
                                            ),
                                          }
                                        : item
                                    )
                                  );
                                }}
                                placeholder={`Phương án ${opt.id.toUpperCase()}`}
                                className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs disabled:bg-slate-100"
                              />
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                ))}
              </div>

              <div className="flex justify-end gap-3 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 min-h-[42px]"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={savingExam}
                  className="rounded-lg bg-[#B11116] px-5 py-2 text-xs font-semibold text-white hover:bg-[#8F0D12] disabled:opacity-60 min-h-[42px]"
                >
                  {savingExam ? 'Đang lưu đề thi...' : 'Phát hành đề thi'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
