import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  Flag,
  Maximize2,
  Send,
  ShieldAlert,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { apiRequest } from '../lib/api';
import { formatDurationSeconds } from '../lib/examEngine';
import type { AttemptDTO, ViolationType } from '../types';

interface ExamRunnerViewProps {
  attemptId: number;
  onSubmitted: (attemptId: number) => void;
  onExit: () => void;
}

export function ExamRunnerView({ attemptId, onSubmitted, onExit }: ExamRunnerViewProps) {
  const [attempt, setAttempt] = useState<AttemptDTO | null>(null);
  const [answers, setAnswers] = useState<Record<number, string | string[]>>({});
  const [flagged, setFlagged] = useState<Record<number, boolean>>({});
  const [currentIdx, setCurrentIdx] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState<number>(1800);
  const [violationCount, setViolationCount] = useState(0);
  const [warningBanner, setWarningBanner] = useState('');
  const [savedNotice, setSavedNotice] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(() =>
    typeof document !== 'undefined' ? Boolean(document.fullscreenElement) : false
  );

  const startedAtMsRef = useRef<number>(Date.now());
  const submittedRef = useRef<boolean>(false);
  const exitingRef = useRef<boolean>(false);
  const wasFullscreenRef = useRef<boolean>(
    typeof document !== 'undefined' ? Boolean(document.fullscreenElement) : false
  );
  const autoFullscreenTriedRef = useRef<boolean>(false);
  const lastViolationTsRef = useRef<number>(0);

  useEffect(() => {
    let active = true;
    apiRequest<{ attempt: AttemptDTO }>(`/api/attempts/${attemptId}`)
      .then((res) => {
        if (!active) return;
        const att = res.attempt;
        if (att.status !== 'IN_PROGRESS') {
          onSubmitted(att.id);
          return;
        }
        setAttempt(att);
        setViolationCount(att.violationCount);

        const initialAns: Record<number, string | string[]> = {};
        const initialFlag: Record<number, boolean> = {};
        for (const a of att.answers ?? []) {
          initialAns[a.questionId] = a.answer;
          initialFlag[a.questionId] = a.isFlagged;
        }
        setAnswers(initialAns);
        setFlagged(initialFlag);

        const startedNorm = att.startedAt.includes('T')
          ? att.startedAt
          : `${att.startedAt.replace(' ', 'T')}Z`;
        const startedMs = new Date(startedNorm).getTime();
        const elapsed = Number.isNaN(startedMs)
          ? 0
          : Math.max(0, Math.floor((Date.now() - startedMs) / 1000));
        startedAtMsRef.current = Number.isNaN(startedMs) ? Date.now() : startedMs;
        const limitSec = att.durationLimitMinutes * 60;
        setSecondsLeft(Math.max(5, limitSec - elapsed));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [attemptId, onSubmitted]);

  const handleFinalSubmit = useCallback(async () => {
    if (submittedRef.current) return;
    submittedRef.current = true;
    exitingRef.current = true;
    setSubmitting(true);
    const elapsedSeconds = Math.max(1, Math.round((Date.now() - startedAtMsRef.current) / 1000));
    try {
      await apiRequest(`/api/attempts/${attemptId}/submit`, {
        method: 'POST',
        body: JSON.stringify({ elapsedSeconds, answers }),
      });
      if (document.fullscreenElement) {
        document.exitFullscreen().catch(() => {});
      }
      onSubmitted(attemptId);
    } catch {
      submittedRef.current = false;
      exitingRef.current = false;
      setSubmitting(false);
    }
  }, [answers, attemptId, onSubmitted]);

  const enterFullscreen = useCallback(() => {
    const el = document.documentElement;
    if (!el.requestFullscreen || document.fullscreenElement) return;
    el.requestFullscreen()
      .then(() => {
        wasFullscreenRef.current = true;
        setIsFullscreen(true);
      })
      .catch(() => {
        setIsFullscreen(Boolean(document.fullscreenElement));
      });
  }, []);

  const handleTempExit = useCallback(() => {
    exitingRef.current = true;
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    }
    onExit();
  }, [onExit]);

  // Countdown timer
  useEffect(() => {
    if (!attempt || loading) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          handleFinalSubmit();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [attempt, loading, handleFinalSubmit]);

  // Anti-cheat guard
  const recordViolation = useCallback(
    async (type: ViolationType, detail: string) => {
      if (submittedRef.current || !attempt) return;
      const now = Date.now();
      if (now - lastViolationTsRef.current < 1500) return;
      lastViolationTsRef.current = now;

      const elapsedSeconds = Math.max(1, Math.round((now - startedAtMsRef.current) / 1000));
      try {
        const res = await apiRequest<{
          violationCount: number;
          maxViolations: number;
          remaining: number;
          autoSubmitted: boolean;
        }>(`/api/attempts/${attemptId}/violation`, {
          method: 'POST',
          body: JSON.stringify({ type, detail, elapsedSeconds }),
        });
        setViolationCount(res.violationCount);
        setWarningBanner(
          `${detail} (Vi phạm ${res.violationCount}/${res.maxViolations} — còn ${res.remaining} lần trước khi hệ thống tự nộp bài).`
        );
        if (res.autoSubmitted) {
          submittedRef.current = true;
          onSubmitted(attemptId);
        }
      } catch {
        // Ignore transient network errors during unload
      }
    },
    [attempt, attemptId, onSubmitted]
  );

  useEffect(() => {
    if (!attempt || loading) return;

    if (!autoFullscreenTriedRef.current) {
      autoFullscreenTriedRef.current = true;
      if (document.fullscreenElement) {
        wasFullscreenRef.current = true;
        setIsFullscreen(true);
      } else {
        enterFullscreen();
      }
    }

    const onVisibility = () => {
      if (document.hidden) {
        recordViolation('TAB_SWITCH', 'Phát hiện chuyển sang tab hoặc ứng dụng khác.');
      }
    };
    const onBlur = () => {
      recordViolation('WINDOW_BLUR', 'Cửa sổ làm bài mất tiêu điểm.');
    };
    const onCopyPaste = (e: ClipboardEvent) => {
      e.preventDefault();
      recordViolation('COPY_PASTE', 'Thao tác sao chép / dán nội dung bị chặn.');
    };
    const onContext = (e: MouseEvent) => {
      e.preventDefault();
      recordViolation('CONTEXT_MENU', 'Menu chuột phải bị vô hiệu hóa khi đang thi.');
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === 'F12' ||
        ((e.ctrlKey || e.metaKey) && e.shiftKey && ['I', 'J', 'C'].includes(e.key.toUpperCase())) ||
        ((e.ctrlKey || e.metaKey) && e.key.toUpperCase() === 'U')
      ) {
        e.preventDefault();
        recordViolation('DEVTOOLS_SHORTCUT', 'Phát hiện tổ hợp phím kiểm tra mã nguồn / DevTools.');
      }
    };
    const onFullscreenChange = () => {
      const active = Boolean(document.fullscreenElement);
      setIsFullscreen(active);
      if (active) {
        wasFullscreenRef.current = true;
      } else if (wasFullscreenRef.current && !exitingRef.current && !submittedRef.current) {
        recordViolation('EXIT_FULLSCREEN', 'Bạn đã thoát khỏi chế độ toàn màn hình.');
      }
    };

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('blur', onBlur);
    document.addEventListener('copy', onCopyPaste);
    document.addEventListener('paste', onCopyPaste);
    document.addEventListener('cut', onCopyPaste);
    document.addEventListener('contextmenu', onContext);
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('fullscreenchange', onFullscreenChange);

    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('copy', onCopyPaste);
      document.removeEventListener('paste', onCopyPaste);
      document.removeEventListener('cut', onCopyPaste);
      document.removeEventListener('contextmenu', onContext);
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('fullscreenchange', onFullscreenChange);
    };
  }, [attempt, loading, recordViolation, enterFullscreen]);

  async function saveAnswer(questionId: number, value: string | string[], isFlag?: boolean) {
    const nextFlag = isFlag !== undefined ? isFlag : Boolean(flagged[questionId]);
    setAnswers((prev) => ({ ...prev, [questionId]: value }));
    if (isFlag !== undefined) {
      setFlagged((prev) => ({ ...prev, [questionId]: isFlag }));
    }
    try {
      await apiRequest(`/api/attempts/${attemptId}/answer`, {
        method: 'PUT',
        body: JSON.stringify({ questionId, answer: value, isFlagged: nextFlag }),
      });
      const now = new Date();
      setSavedNotice(
        `Đã tự động lưu lúc ${String(now.getHours()).padStart(2, '0')}:${String(
          now.getMinutes()
        ).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`
      );
    } catch {
      // handled gracefully
    }
  }

  if (loading || !attempt) {
    return (
      <div className="mx-auto max-w-4xl py-16 text-center text-sm text-slate-600">
        Đang chuẩn bị phòng thi...
      </div>
    );
  }

  const questions = attempt.questions ?? [];
  const currentQ = questions[currentIdx];
  const answeredCount = questions.filter((q) => {
    const val = answers[q.id];
    if (Array.isArray(val)) return val.length > 0;
    return typeof val === 'string' && val.trim().length > 0;
  }).length;

  const isUrgent = secondsLeft <= 300;

  return (
    <div className="min-h-screen bg-[#F9FAFB] text-slate-900 select-none">
      {/* Top Exam Runner Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-500 truncate">{attempt.className}</p>
            <h1 className="font-display text-sm font-bold text-slate-900 truncate sm:text-base">
              {attempt.examTitle}
            </h1>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div
              className={`rounded-lg border px-3 py-1.5 font-mono-num text-sm font-bold ${
                isUrgent
                  ? 'border-red-300 bg-[#FEF2F2] text-[#B11116]'
                  : 'border-slate-200 bg-slate-50 text-slate-900'
              }`}
            >
              {formatDurationSeconds(secondsLeft)}
            </div>

            <button
              type="button"
              onClick={enterFullscreen}
              aria-label={isFullscreen ? 'Đang ở chế độ toàn màn hình' : 'Bật toàn màn hình'}
              className={`hidden sm:inline-flex h-10 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium ${
                isFullscreen
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'
              }`}
            >
              <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{isFullscreen ? 'Đang toàn màn hình' : 'Bật toàn màn hình'}</span>
            </button>

            <button
              type="button"
              onClick={() => setConfirmOpen(true)}
              className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#B11116] px-4 text-xs font-semibold text-white hover:bg-[#8F0D12] whitespace-nowrap"
            >
              <Send className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Nộp bài</span>
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {!isFullscreen && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-950">
            <div className="flex items-center gap-2.5">
              <Maximize2 className="h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
              <span>
                Phòng thi trực tuyến hoạt động ở <strong>chế độ toàn màn hình</strong> để đảm bảo công bằng.
              </span>
            </div>
            <button
              type="button"
              onClick={enterFullscreen}
              className="rounded-lg bg-[#B11116] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#8F0D12] whitespace-nowrap"
            >
              Bật toàn màn hình ngay
            </button>
          </div>
        )}

        {warningBanner && (
          <div
            role="alert"
            className="mb-4 flex items-start gap-3 rounded-xl border border-red-300 bg-[#FEF2F2] px-4 py-3 text-sm text-[#991B1B]"
          >
            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-[#B11116]" aria-hidden="true" />
            <div className="flex-1">
              <p className="font-bold">Cảnh báo chống gian lận</p>
              <p className="text-xs">{warningBanner}</p>
            </div>
          </div>
        )}

        <div className="grid gap-6 lg:grid-cols-12">
          {/* Question Area */}
          <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-8">
            {currentQ && (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
                  <div>
                    <span className="text-xs font-bold text-[#B11116]">
                      Câu {currentIdx + 1} / {questions.length}
                    </span>
                    <span className="ml-2 text-xs text-slate-500">
                      ·{' '}
                      {currentQ.type === 'SINGLE_CHOICE'
                        ? 'Chọn 1 đáp án'
                        : currentQ.type === 'MULTI_CHOICE'
                          ? 'Chọn nhiều đáp án (chia điểm từng phần)'
                          : currentQ.type === 'TRUE_FALSE'
                            ? 'Đúng / Sai'
                            : 'Tự luận'}{' '}
                      · <span className="font-mono-num font-semibold">{currentQ.points} điểm</span>
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      saveAnswer(currentQ.id, answers[currentQ.id] ?? '', !flagged[currentQ.id])
                    }
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                      flagged[currentQ.id]
                        ? 'border-amber-300 bg-amber-50 text-amber-800'
                        : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <Flag className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{flagged[currentQ.id] ? 'Đã đánh dấu' : 'Đánh dấu xem lại'}</span>
                  </button>
                </div>

                <h2 className="mt-5 text-base font-semibold leading-relaxed text-slate-900 sm:text-lg">
                  {currentQ.prompt}
                </h2>

                <div className="mt-6 space-y-3">
                  {currentQ.type === 'ESSAY' ? (
                    <textarea
                      rows={8}
                      value={typeof answers[currentQ.id] === 'string' ? answers[currentQ.id] : ''}
                      onChange={(e) => setAnswers((prev) => ({ ...prev, [currentQ.id]: e.target.value }))}
                      onBlur={(e) => saveAnswer(currentQ.id, e.target.value)}
                      placeholder="Nhập bài làm tự luận của bạn tại đây..."
                      className="w-full rounded-xl border border-slate-300 p-4 text-sm leading-relaxed text-slate-900 focus:border-[#B11116] focus:outline-none focus:ring-2 focus:ring-[#B11116]/20 select-text"
                    />
                  ) : (
                    currentQ.options.map((opt, oi) => {
                      const currentAns = answers[currentQ.id];
                      const isSelected =
                        currentQ.type === 'MULTI_CHOICE'
                          ? Array.isArray(currentAns) && currentAns.includes(opt.id)
                          : currentAns === opt.id;
                      const letter =
                        currentQ.type === 'TRUE_FALSE' ? '' : `${String.fromCharCode(65 + oi)}. `;

                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => {
                            if (currentQ.type === 'MULTI_CHOICE') {
                              const prevArr = Array.isArray(currentAns) ? currentAns : [];
                              const nextArr = prevArr.includes(opt.id)
                                ? prevArr.filter((x) => x !== opt.id)
                                : [...prevArr, opt.id];
                              saveAnswer(currentQ.id, nextArr);
                            } else {
                              saveAnswer(currentQ.id, opt.id);
                            }
                          }}
                          className={`flex w-full items-center gap-3 rounded-xl border p-4 text-left text-sm transition-colors min-h-[52px] ${
                            isSelected
                              ? 'border-[#B11116] bg-[#FEF2F2] font-semibold text-slate-900'
                              : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                          }`}
                        >
                          <span
                            className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-xs ${
                              isSelected
                                ? 'border-[#B11116] bg-[#B11116] text-white'
                                : 'border-slate-300 bg-white text-slate-500'
                            }`}
                          >
                            {isSelected ? <Check className="h-3.5 w-3.5" /> : oi + 1}
                          </span>
                          <span>
                            {letter}
                            {opt.text}
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>

                <div className="mt-8 flex items-center justify-between border-t border-slate-100 pt-4">
                  <button
                    type="button"
                    disabled={currentIdx === 0}
                    onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 min-h-[42px]"
                  >
                    <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                    <span>Câu trước</span>
                  </button>

                  <span className="text-xs text-slate-400">{savedNotice || 'Hệ thống tự động lưu'}</span>

                  <button
                    type="button"
                    disabled={currentIdx >= questions.length - 1}
                    onClick={() => setCurrentIdx((i) => Math.min(questions.length - 1, i + 1))}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40 min-h-[42px]"
                  >
                    <span>Câu tiếp theo</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </>
            )}
          </div>

          {/* Question Navigator & Anti-cheat Sidebar */}
          <aside className="space-y-4 lg:col-span-4">
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-sm font-bold text-slate-900">Danh sách câu hỏi</h3>
                <span className="font-mono-num text-xs font-semibold text-slate-600">
                  {answeredCount}/{questions.length} đã làm
                </span>
              </div>

              <div className="mt-4 grid grid-cols-5 gap-2">
                {questions.map((q, idx) => {
                  const val = answers[q.id];
                  const isDone = Array.isArray(val)
                    ? val.length > 0
                    : typeof val === 'string' && val.trim().length > 0;
                  const isFlag = Boolean(flagged[q.id]);
                  const isCurrent = idx === currentIdx;
                  return (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => setCurrentIdx(idx)}
                      className={`relative flex h-11 items-center justify-center rounded-lg border font-mono-num text-xs font-bold transition-colors ${
                        isCurrent
                          ? 'border-[#B11116] bg-[#B11116] text-white'
                          : isFlag
                            ? 'border-amber-400 bg-amber-50 text-amber-900'
                            : isDone
                              ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {idx + 1}
                    </button>
                  );
                })}
              </div>

              <div className="mt-4 flex flex-wrap gap-3 border-t border-slate-100 pt-3 text-[11px] text-slate-500">
                <span>Đang chọn: Đỏ</span>
                <span>·</span>
                <span>Đã làm: Xanh lá</span>
                <span>·</span>
                <span>Đánh dấu: Vàng</span>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-900">Giám sát phòng thi</span>
                <span
                  className={`font-mono-num text-xs font-bold ${
                    violationCount > 0 ? 'text-[#B11116]' : 'text-emerald-700'
                  }`}
                >
                  {violationCount}/{attempt.maxViolations} vi phạm
                </span>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-slate-600">
                Không chuyển tab, thoát toàn màn hình, sao chép/dán hoặc mở công cụ nhà phát triển.
                Vượt ngưỡng {attempt.maxViolations} lần hệ thống sẽ tự động nộp bài.
              </p>
              <button
                type="button"
                onClick={handleTempExit}
                className="mt-4 w-full rounded-lg border border-slate-200 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50"
              >
                Tạm thoát về trang chủ (lưu bài dở)
              </button>
            </div>
          </aside>
        </div>
      </div>

      {/* Confirm Submit Dialog */}
      {confirmOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center gap-3">
              <AlertTriangle className="h-6 w-6 text-[#B11116]" aria-hidden="true" />
              <h3 className="font-display text-lg font-bold text-slate-900">Xác nhận nộp bài thi</h3>
            </div>
            <p className="mt-2 text-sm text-slate-600">
              Bạn đã trả lời <strong>{answeredCount}/{questions.length}</strong> câu hỏi. Sau khi
              nộp bài, bạn không thể chỉnh sửa đáp án.
            </p>
            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 min-h-[42px]"
              >
                Làm tiếp
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleFinalSubmit}
                className="rounded-lg bg-[#B11116] px-5 py-2 text-xs font-semibold text-white hover:bg-[#8F0D12] disabled:opacity-60 min-h-[42px]"
              >
                {submitting ? 'Đang nộp bài...' : 'Xác nhận nộp bài'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
