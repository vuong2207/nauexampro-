import { CheckCircle2, ClipboardCheck, Clock, Printer, Send } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { apiRequest, formatViDateTime } from '../lib/api';
import type { AttemptDTO } from '../types';

export function GradingView({ onViewAttempt }: { onViewAttempt?: (attemptId: number) => void }) {
  const [queue, setQueue] = useState<AttemptDTO[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [detail, setDetail] = useState<AttemptDTO | null>(null);
  const [scores, setScores] = useState<Record<number, number>>({});
  const [comments, setComments] = useState<Record<number, string>>({});
  const [summaryFeedback, setSummaryFeedback] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');

  const loadQueue = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ attempts: AttemptDTO[] }>('/api/grading/queue');
      setQueue(res.attempts);
      if (res.attempts.length > 0 && selectedId === null) {
        setSelectedId(res.attempts[0].id);
      }
    } finally {
      setLoading(false);
    }
  }, [selectedId]);

  useEffect(() => {
    loadQueue();
  }, [loadQueue]);

  useEffect(() => {
    if (!selectedId) {
      setDetail(null);
      return;
    }
    apiRequest<{ attempt: AttemptDTO }>(`/api/attempts/${selectedId}`).then((res) => {
      const att = res.attempt;
      setDetail(att);
      setSummaryFeedback(att.teacherSummaryFeedback || '');
      const nextScores: Record<number, number> = {};
      const nextComments: Record<number, string> = {};
      for (const a of att.answers ?? []) {
        nextScores[a.questionId] = a.manualPoints !== null ? a.manualPoints : a.finalPoints;
        nextComments[a.questionId] = a.teacherComment || '';
      }
      setScores(nextScores);
      setComments(nextComments);
    });
  }, [selectedId]);

  async function handlePublish(publish: boolean) {
    if (!detail) return;
    setSaving(true);
    setNotice('');
    try {
      const grades = (detail.questions ?? []).map((q) => ({
        questionId: q.id,
        points: scores[q.id] ?? 0,
        comment: comments[q.id] ?? '',
      }));
      const res = await apiRequest<{ attempt: AttemptDTO }>(`/api/grading/${detail.id}`, {
        method: 'POST',
        body: JSON.stringify({ grades, teacherSummaryFeedback: summaryFeedback, publish }),
      });
      setDetail(res.attempt);
      setNotice(publish ? 'Đã chấm điểm và công bố tới học viên.' : 'Đã lưu bản nháp chấm điểm.');
      await loadQueue();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* Left Queue */}
      <aside className="rounded-xl border border-slate-200 bg-white p-4 lg:col-span-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <h2 className="font-display text-sm font-bold text-slate-900">
            Danh sách bài thi ({queue.length})
          </h2>
          <ClipboardCheck className="h-4 w-4 text-[#B11116]" aria-hidden="true" />
        </div>

        <div className="mt-3 space-y-2 max-h-[65vh] overflow-y-auto">
          {loading ? (
            <p className="py-6 text-center text-xs text-slate-500">Đang tải danh sách...</p>
          ) : queue.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-500">Chưa có bài thi nào được nộp.</p>
          ) : (
            queue.map((item) => {
              const isSelected = selectedId === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setNotice('');
                    setSelectedId(item.id);
                  }}
                  className={`w-full rounded-lg border p-3 text-left transition-colors ${
                    isSelected
                      ? 'border-[#B11116] bg-[#FEF2F2]'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-xs font-bold text-slate-900">
                      {item.studentName}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 text-[11px] font-semibold shrink-0 ${
                        item.status === 'SUBMITTED' ? 'text-amber-700' : 'text-emerald-700'
                      }`}
                    >
                      {item.status === 'SUBMITTED' ? (
                        <>
                          <Clock className="h-3 w-3" /> Chờ chấm
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="h-3 w-3" /> {item.score10.toFixed(1)}/10
                        </>
                      )}
                    </span>
                  </div>
                  <p className="mt-1 truncate text-xs text-slate-600">{item.examTitle}</p>
                  <p className="mt-0.5 text-[11px] text-slate-400">
                    {formatViDateTime(item.submittedAt)} · Vi phạm: {item.violationCount}
                  </p>
                </button>
              );
            })
          )}
        </div>
      </aside>

      {/* Right Grading Workbench */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-8">
        {!detail ? (
          <div className="py-16 text-center text-sm text-slate-500">
            Chọn một bài thi bên trái để chấm điểm tự luận và nhận xét.
          </div>
        ) : (
          <div className="space-y-6">
            <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-xs text-slate-500">
                  {detail.className} · {detail.studentCode || detail.studentEmail}
                </p>
                <h3 className="font-display text-lg font-bold text-slate-900">
                  {detail.studentName} — {detail.examTitle}
                </h3>
              </div>
              <div className="flex items-center gap-4">
                {onViewAttempt && (
                  <button
                    type="button"
                    onClick={() => onViewAttempt(detail.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap min-h-[38px]"
                  >
                    <Printer className="h-3.5 w-3.5 text-[#B11116]" aria-hidden="true" />
                    <span>Xem &amp; In kết quả</span>
                  </button>
                )}
                <div className="text-right">
                  <p className="text-xs text-slate-500">Điểm hiện tại</p>
                  <p className="font-mono-num text-2xl font-extrabold text-[#B11116]">
                    {detail.score10.toFixed(2)} / 10
                  </p>
                </div>
              </div>
            </div>

            {notice && (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800">
                {notice}
              </div>
            )}

            <div className="space-y-4">
              {(detail.questions ?? []).map((q, idx) => {
                const ans = (detail.answers ?? []).find((a) => a.questionId === q.id);
                return (
                  <div key={q.id} className="rounded-xl border border-slate-200 p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#B11116]">
                        Câu {idx + 1} ·{' '}
                        {q.type === 'ESSAY' ? 'Tự luận (Chấm thủ công)' : 'Trắc nghiệm (Chấm tự động)'}
                      </span>
                      <div className="flex items-center gap-2">
                        <label className="text-xs text-slate-600">
                          Điểm:
                          <input
                            type="number"
                            step="0.25"
                            min={0}
                            max={q.points}
                            value={scores[q.id] ?? 0}
                            onChange={(e) =>
                              setScores((prev) => ({ ...prev, [q.id]: Number(e.target.value) }))
                            }
                            className="ml-1.5 w-20 rounded-md border border-slate-300 px-2 py-1 text-xs font-mono-num"
                          />
                        </label>
                        <span className="font-mono-num text-xs text-slate-500">/ {q.points}</span>
                      </div>
                    </div>

                    <p className="text-sm font-semibold text-slate-900">{q.prompt}</p>

                    <div className="rounded-lg bg-slate-50 p-3 text-xs text-slate-800 whitespace-pre-wrap">
                      <span className="font-semibold text-slate-500">Bài làm: </span>
                      {ans
                        ? Array.isArray(ans.answer)
                          ? ans.answer.join(', ') || '(Trống)'
                          : ans.answer || '(Trống)'
                        : '(Trống)'}
                    </div>

                    <input
                      type="text"
                      value={comments[q.id] ?? ''}
                      onChange={(e) =>
                        setComments((prev) => ({ ...prev, [q.id]: e.target.value }))
                      }
                      placeholder="Nhập nhận xét riêng cho câu này..."
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs focus:border-[#B11116] focus:outline-none"
                    />
                  </div>
                );
              })}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Nhận xét tổng quát bài thi
              </label>
              <textarea
                rows={3}
                value={summaryFeedback}
                onChange={(e) => setSummaryFeedback(e.target.value)}
                placeholder="Ghi chú tổng kết cho học viên..."
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#B11116] focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap justify-end gap-3 border-t border-slate-100 pt-4">
              <button
                type="button"
                disabled={saving}
                onClick={() => handlePublish(false)}
                className="rounded-lg border border-slate-300 px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 min-h-[42px]"
              >
                Lưu nháp điểm
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => handlePublish(true)}
                className="inline-flex items-center gap-2 rounded-lg bg-[#B11116] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#8F0D12] min-h-[42px]"
              >
                <Send className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{saving ? 'Đang lưu...' : 'Chấm & Công bố điểm'}</span>
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
