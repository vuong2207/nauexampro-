import { CheckCircle2, FileUp, Plus, X } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { apiRequest, formatViDateTime } from '../lib/api';
import type { AssignmentItem, AssignmentSubmissionItem, ClassItem, UserDTO } from '../types';

export function AssignmentsView({ user }: { user: UserDTO }) {
  const [assignments, setAssignments] = useState<AssignmentItem[]>([]);
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);

  // Create Assignment form
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [classId, setClassId] = useState(0);
  const [dueAt, setDueAt] = useState('2026-12-15T23:59');
  const [maxScore, setMaxScore] = useState(10);

  // Student Submit modal
  const [submitTarget, setSubmitTarget] = useState<AssignmentItem | null>(null);
  const [subContent, setSubContent] = useState('');
  const [subFile, setSubFile] = useState('');

  // Teacher Grade modal
  const [gradeTarget, setGradeTarget] = useState<AssignmentItem | null>(null);
  const [submissions, setSubmissions] = useState<AssignmentSubmissionItem[]>([]);
  const [gradeInputs, setGradeInputs] = useState<Record<number, { score: number; feedback: string }>>({});

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [aRes, cRes] = await Promise.all([
        apiRequest<{ assignments: AssignmentItem[] }>('/api/assignments'),
        apiRequest<{ classes: ClassItem[] }>('/api/classes'),
      ]);
      setAssignments(aRes.assignments);
      setClasses(cRes.classes);
      if (cRes.classes.length > 0 && classId === 0) setClassId(cRes.classes[0].id);
    } finally {
      setLoading(false);
    }
  }, [classId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    await apiRequest('/api/assignments', {
      method: 'POST',
      body: JSON.stringify({ title, description, classId, dueAt, maxScore }),
    });
    setShowCreate(false);
    setTitle('');
    setDescription('');
    await loadData();
  }

  async function handleStudentSubmit(e: FormEvent) {
    e.preventDefault();
    if (!submitTarget) return;
    await apiRequest(`/api/assignments/${submitTarget.id}/submit`, {
      method: 'POST',
      body: JSON.stringify({ content: subContent, attachmentName: subFile }),
    });
    setSubmitTarget(null);
    await loadData();
  }

  async function openTeacherSubmissions(item: AssignmentItem) {
    setGradeTarget(item);
    const res = await apiRequest<{ submissions: AssignmentSubmissionItem[] }>(
      `/api/assignments/${item.id}/submissions`
    );
    setSubmissions(res.submissions);
    const initial: Record<number, { score: number; feedback: string }> = {};
    for (const s of res.submissions) {
      initial[s.id] = { score: s.score ?? item.maxScore, feedback: s.feedback || '' };
    }
    setGradeInputs(initial);
  }

  async function saveSubmissionGrade(subId: number) {
    const g = gradeInputs[subId];
    if (!g) return;
    await apiRequest(`/api/assignments/submissions/${subId}/grade`, {
      method: 'POST',
      body: JSON.stringify(g),
    });
    if (gradeTarget) await openTeacherSubmissions(gradeTarget);
    await loadData();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900">Bài tập học phần</h2>
          <p className="text-xs text-slate-500">
            Giao bài tập, theo dõi hạn nộp, nộp bài trực tuyến và phản hồi điểm
          </p>
        </div>

        {user.role !== 'STUDENT' && (
          <button
            type="button"
            onClick={() => setShowCreate(true)}
            className="inline-flex items-center gap-2 rounded-lg bg-[#B11116] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#8F0D12] min-h-[44px]"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Giao bài tập mới</span>
          </button>
        )}
      </div>

      {loading ? (
        <div className="space-y-4">
          {[1, 2].map((n) => (
            <div key={n} className="h-32 animate-pulse rounded-xl border border-slate-200 bg-white" />
          ))}
        </div>
      ) : assignments.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          Chưa có bài tập nào được giao.
        </div>
      ) : (
        <div className="space-y-4">
          {assignments.map((item) => (
            <article
              key={item.id}
              className="rounded-xl border border-slate-200 bg-white p-6"
            >
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="space-y-1.5">
                  <p className="text-xs font-medium text-slate-500">
                    {item.className} · Hạn nộp: {formatViDateTime(item.dueAt)} · Thang điểm{' '}
                    <span className="font-mono-num">{item.maxScore}</span>
                  </p>
                  <h3 className="font-display text-lg font-bold text-slate-900">{item.title}</h3>
                  <p className="text-sm text-slate-600">{item.description}</p>
                </div>

                <div className="shrink-0">
                  {user.role === 'STUDENT' ? (
                    <button
                      type="button"
                      onClick={() => {
                        setSubmitTarget(item);
                        setSubContent(item.mySubmission?.content || '');
                        setSubFile(item.mySubmission?.attachmentName || '');
                      }}
                      className={`inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-xs font-semibold min-h-[42px] ${
                        item.mySubmission
                          ? 'border border-emerald-200 bg-emerald-50 text-emerald-800'
                          : 'bg-[#B11116] text-white hover:bg-[#8F0D12]'
                      }`}
                    >
                      {item.mySubmission ? (
                        <>
                          <CheckCircle2 className="h-4 w-4" />
                          <span>Cập nhật bài nộp</span>
                        </>
                      ) : (
                        <>
                          <FileUp className="h-4 w-4" />
                          <span>Nộp bài tập</span>
                        </>
                      )}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => openTeacherSubmissions(item)}
                      className="rounded-lg border border-slate-300 px-4 py-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 min-h-[42px]"
                    >
                      Chấm bài ({item.submissionCount ?? 0} đã nộp)
                    </button>
                  )}
                </div>
              </div>

              {user.role === 'STUDENT' && item.mySubmission && (
                <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-slate-800">
                      Đã nộp lúc {formatViDateTime(item.mySubmission.submittedAt)}
                      {item.mySubmission.attachmentName ? ` · Tệp: ${item.mySubmission.attachmentName}` : ''}
                    </span>
                    <span className="font-mono-num font-bold text-[#B11116]">
                      {item.mySubmission.score !== null
                        ? `Điểm: ${item.mySubmission.score} / ${item.maxScore}`
                        : 'Chờ giảng viên chấm'}
                    </span>
                  </div>
                  {item.mySubmission.feedback && (
                    <p className="mt-1.5 text-slate-700">
                      <strong>Phản hồi:</strong> {item.mySubmission.feedback}
                    </p>
                  )}
                </div>
              )}
            </article>
          ))}
        </div>
      )}

      {/* Create Assignment Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-display text-lg font-bold text-slate-900">Giao bài tập mới</h3>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                aria-label="Đóng"
                className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700">Tiêu đề</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Lớp học</label>
                <select
                  value={classId}
                  onChange={(e) => setClassId(Number(e.target.value))}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code} — {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Hạn nộp</label>
                  <input
                    type="datetime-local"
                    required
                    value={dueAt}
                    onChange={(e) => setDueAt(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Điểm tối đa</label>
                  <input
                    type="number"
                    min={1}
                    value={maxScore}
                    onChange={(e) => setMaxScore(Number(e.target.value))}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono-num"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Yêu cầu chi tiết</label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 min-h-[40px]"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[#B11116] px-4 py-2 text-xs font-semibold text-white hover:bg-[#8F0D12] min-h-[40px]"
                >
                  Giao bài
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Student Submit Modal */}
      {submitTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-display text-base font-bold text-slate-900">
                Nộp bài: {submitTarget.title}
              </h3>
              <button
                type="button"
                onClick={() => setSubmitTarget(null)}
                aria-label="Đóng"
                className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleStudentSubmit} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700">Nội dung bài làm</label>
                <textarea
                  required
                  rows={5}
                  value={subContent}
                  onChange={(e) => setSubContent(e.target.value)}
                  placeholder="Trình bày nội dung hoặc dán liên kết tài liệu bài làm..."
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Tên tệp đính kèm (tùy chọn)
                </label>
                <input
                  type="text"
                  value={subFile}
                  onChange={(e) => setSubFile(e.target.value)}
                  placeholder="bai_tap_tuan_4.pdf"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setSubmitTarget(null)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 min-h-[40px]"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[#B11116] px-5 py-2 text-xs font-semibold text-white hover:bg-[#8F0D12] min-h-[40px]"
                >
                  Xác nhận nộp bài
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Teacher Grading Modal */}
      {gradeTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-2xl rounded-2xl border border-slate-200 bg-white p-6 shadow-xl max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-display text-base font-bold text-slate-900">
                Bài nộp — {gradeTarget.title}
              </h3>
              <button
                type="button"
                onClick={() => setGradeTarget(null)}
                aria-label="Đóng"
                className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-4 space-y-4">
              {submissions.length === 0 ? (
                <p className="py-8 text-center text-sm text-slate-500">Chưa có học viên nào nộp bài.</p>
              ) : (
                submissions.map((s) => (
                  <div key={s.id} className="rounded-xl border border-slate-200 p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm font-bold text-slate-900">{s.studentName}</p>
                        <p className="text-xs text-slate-500">
                          {s.studentCode || 'SV'} · Nộp lúc {formatViDateTime(s.submittedAt)}
                        </p>
                      </div>
                      {s.attachmentName && (
                        <span className="font-mono-num text-xs text-[#B11116]">
                          {s.attachmentName}
                        </span>
                      )}
                    </div>
                    <p className="rounded-lg bg-slate-50 p-3 text-xs text-slate-700 whitespace-pre-wrap">
                      {s.content}
                    </p>
                    <div className="flex flex-wrap items-center gap-3">
                      <input
                        type="number"
                        step="0.5"
                        min={0}
                        max={gradeTarget.maxScore}
                        value={gradeInputs[s.id]?.score ?? 0}
                        onChange={(e) =>
                          setGradeInputs((prev) => ({
                            ...prev,
                            [s.id]: {
                              score: Number(e.target.value),
                              feedback: prev[s.id]?.feedback ?? '',
                            },
                          }))
                        }
                        className="w-24 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-mono-num"
                      />
                      <input
                        type="text"
                        value={gradeInputs[s.id]?.feedback ?? ''}
                        onChange={(e) =>
                          setGradeInputs((prev) => ({
                            ...prev,
                            [s.id]: {
                              score: prev[s.id]?.score ?? 0,
                              feedback: e.target.value,
                            },
                          }))
                        }
                        placeholder="Nhận xét bài tập..."
                        className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => saveSubmissionGrade(s.id)}
                        className="rounded-lg bg-[#B11116] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#8F0D12] min-h-[36px]"
                      >
                        Lưu điểm
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
