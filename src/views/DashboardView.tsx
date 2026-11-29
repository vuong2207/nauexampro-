import {
  AlertTriangle,
  Award,
  BookOpen,
  ClipboardList,
  Eye,
  FileText,
  Printer,
  TrendingUp,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type { NavTabId } from '../components/AppShell';
import { PassRateRingSvg, ScoreDistributionSvg, ScoreTrendSvg } from '../components/SvgCharts';
import { apiRequest, formatViDateTime } from '../lib/api';
import type { AnalyticsOverview, ExamType, UserDTO, UserRole } from '../types';

interface DashboardViewProps {
  user: UserDTO;
  onNavigate: (tab: NavTabId) => void;
}

const ROLE_LABELS: Record<UserRole, string> = {
  ADMIN: 'Quản trị viên',
  TEACHER: 'Giảng viên',
  STUDENT: 'Học viên',
};

const EXAM_TYPE_LABELS: Record<ExamType, string> = {
  MCQ: 'Trắc nghiệm',
  ESSAY: 'Tự luận',
  MIXED: 'Hỗn hợp',
};

export function DashboardView({ user, onNavigate }: DashboardViewProps) {
  const [data, setData] = useState<AnalyticsOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [printPreview, setPrintPreview] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    apiRequest<AnalyticsOverview>('/api/dashboard/analytics')
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Không thể tải dữ liệu thống kê.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-28 animate-pulse rounded-xl border border-slate-200 bg-white" />
          ))}
        </div>
        <div className="h-72 animate-pulse rounded-xl border border-slate-200 bg-white" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-xl border border-red-200 bg-[#FEF2F2] p-6 text-sm text-[#991B1B]">
        {error || 'Không có dữ liệu thống kê.'}
      </div>
    );
  }

  const maxViolation = Math.max(1, ...data.violationBreakdown.map((v) => v.count));
  const printedAt = formatViDateTime(new Date().toISOString());
  const failedCount = Math.max(0, data.totalAttempts - (data.passedCount ?? 0));

  return (
    <div className="space-y-4">
      {/* A4 Print Preview Top Bar (shown only when previewing A4 sheet) */}
      {printPreview && (
        <div className="mx-auto flex max-w-[210mm] flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 print:hidden">
          <p className="text-xs font-semibold text-slate-700">
            Đang xem trước mẫu báo cáo A4 — Bấm &ldquo;In thống kê tổng quát&rdquo; để in hoặc lưu PDF
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setPrintPreview(false)}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap min-h-[38px]"
            >
              <Eye className="h-4 w-4" aria-hidden="true" />
              <span>Thoát xem mẫu in</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 rounded-lg bg-[#B11116] px-4 py-2 text-xs font-semibold text-white hover:bg-[#8F0D12] whitespace-nowrap min-h-[38px]"
            >
              <Printer className="h-4 w-4" aria-hidden="true" />
              <span>In thống kê tổng quát</span>
            </button>
          </div>
        </div>
      )}

      <div
        className={`space-y-6 ${
          printPreview
            ? 'mx-auto max-w-[210mm] rounded-xl border border-slate-300 bg-white p-8 shadow-lg print:max-w-none print:border-0 print:p-0 print:shadow-none'
            : ''
        }`}
      >
        {/* Official NAU Report Header (Visible in Print Preview & Print Media) */}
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
                <p className="text-[11px] text-slate-500">Báo cáo tổng hợp số liệu khảo thí</p>
              </div>
            </div>

            <div className="text-right text-xs">
              <p className="font-display text-sm font-extrabold text-[#B11116]">
                THỐNG KÊ SỐ LIỆU TỔNG QUÁT
              </p>
              <p className="mt-1 font-mono-num text-slate-500">Ngày lập: {printedAt}</p>
              <p className="text-slate-700">
                Người lập: <strong>{user.name}</strong> ({ROLE_LABELS[user.role]})
              </p>
            </div>
          </div>

          {/* Reporter / Candidate Profile Strip */}
          <div className="mt-3 grid grid-cols-2 gap-x-6 gap-y-1 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs sm:grid-cols-4 print:bg-white">
            <div>
              <span className="text-slate-500">Họ tên: </span>
              <strong className="text-slate-900">{user.name}</strong>
            </div>
            <div>
              <span className="text-slate-500">Mã số: </span>
              <strong className="font-mono-num text-slate-900">
                {user.studentCode || 'Chưa cập nhật'}
              </strong>
            </div>
            <div>
              <span className="text-slate-500">Email: </span>
              <span className="font-mono-num text-slate-800">{user.email}</span>
            </div>
            <div>
              <span className="text-slate-500">Đơn vị: </span>
              <span className="text-slate-800">{user.department || 'Đại học Nghệ An'}</span>
            </div>
          </div>
        </header>

        {/* Welcome banner (screen interactive header; hidden in printPreview and on print) */}
        {!printPreview && (
          <section className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-6 xl:flex-row xl:items-center xl:justify-between print:hidden">
            <div>
              <p className="text-xs font-semibold text-[#B11116]">
                Trường Đại học Nghệ An · Cổng khảo thí trực tuyến
              </p>
              <h2 className="mt-1 font-display text-xl font-bold text-slate-900 sm:text-2xl">
                Xin chào, {user.name}
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                {user.role === 'STUDENT'
                  ? 'Theo dõi kết quả thi, bài tập sắp đến hạn và vào phòng thi trực tuyến.'
                  : 'Tổng quan điểm số, bài thi tự luận chờ chấm và giám sát chống gian lận.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => setPrintPreview(true)}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 whitespace-nowrap min-h-[44px]"
              >
                <Eye className="h-4 w-4" aria-hidden="true" />
                <span>Xem mẫu in A4</span>
              </button>

              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 whitespace-nowrap min-h-[44px]"
              >
                <Printer className="h-4 w-4 text-[#B11116]" aria-hidden="true" />
                <span>In thống kê tổng quát</span>
              </button>

              <button
                type="button"
                onClick={() => onNavigate('exams')}
                className="inline-flex items-center gap-2 rounded-lg bg-[#B11116] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#8F0D12] whitespace-nowrap min-h-[44px]"
              >
                <FileText className="h-4 w-4" aria-hidden="true" />
                <span>{user.role === 'STUDENT' ? 'Vào danh sách đề thi' : 'Quản lý đề thi'}</span>
              </button>

              {user.role !== 'STUDENT' && data.pendingGradingCount > 0 && (
                <button
                  type="button"
                  onClick={() => onNavigate('grading')}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50 whitespace-nowrap min-h-[44px]"
                >
                  <ClipboardList className="h-4 w-4 text-[#B11116]" aria-hidden="true" />
                  <span>Chấm bài ({data.pendingGradingCount})</span>
                </button>
              )}
            </div>
          </section>
        )}

      {/* 4 KPI Summary Cards */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 print:grid-cols-4 print-avoid-break">
        <div className="rounded-xl border border-slate-200 bg-white p-5 print:border-slate-300">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Điểm trung bình</span>
            <TrendingUp className="h-4 w-4 text-[#B11116]" aria-hidden="true" />
          </div>
          <p className="mt-3 font-mono-num text-3xl font-bold text-slate-900">
            {data.averageScore10.toFixed(2)}
            <span className="ml-1 text-sm font-normal text-slate-400">/ 10</span>
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Từ {data.totalAttempts} lượt bài đã nộp
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 print:border-slate-300">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Đề thi hiện có</span>
            <FileText className="h-4 w-4 text-slate-400" aria-hidden="true" />
          </div>
          <p className="mt-3 font-mono-num text-3xl font-bold text-slate-900">{data.totalExams}</p>
          <p className="mt-1 text-xs text-slate-500">
            Trên {data.activeClasses} lớp học phần
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 print:border-slate-300">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Chờ chấm tự luận</span>
            <BookOpen className="h-4 w-4 text-amber-600" aria-hidden="true" />
          </div>
          <p className="mt-3 font-mono-num text-3xl font-bold text-slate-900">
            {data.pendingGradingCount}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {data.pendingGradingCount > 0 ? 'Cần giảng viên duyệt điểm' : 'Đã chấm hoàn tất'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 print:border-slate-300">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Cảnh báo vi phạm</span>
            <AlertTriangle className="h-4 w-4 text-[#B11116]" aria-hidden="true" />
          </div>
          <p className="mt-3 font-mono-num text-3xl font-bold text-slate-900">
            {data.totalViolations}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Ghi nhận bởi hệ thống giám sát
          </p>
        </div>
      </section>

      {/* Summary Bar for Print/Report Metrics */}
      <section className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-white px-5 py-3.5 text-xs sm:grid-cols-4 print:grid-cols-4 print:border-slate-300 print-avoid-break">
        <div>
          <span className="text-slate-500">Tổng lượt thi đã nộp: </span>
          <strong className="font-mono-num text-slate-900">{data.totalAttempts}</strong>
        </div>
        <div>
          <span className="text-slate-500">Số lượt đạt chuẩn: </span>
          <strong className="font-mono-num text-emerald-700">{data.passedCount ?? 0}</strong>
        </div>
        <div>
          <span className="text-slate-500">Số lượt chưa đạt: </span>
          <strong className="font-mono-num text-[#B11116]">{failedCount}</strong>
        </div>
        <div>
          <span className="text-slate-500">Tỉ lệ đạt chuẩn: </span>
          <strong className="font-mono-num text-slate-900">{data.passRate}%</strong>
        </div>
      </section>

      {/* Charts Row 1 */}
      <section className="grid gap-6 lg:grid-cols-12 print-avoid-break">
        <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7 print:border-slate-300">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-display text-base font-bold text-slate-900">
                Phân bố điểm theo thang 10
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                Số lượng bài thi theo từng khoảng điểm
              </p>
            </div>
          </div>
          <div className="mt-4">
            <ScoreDistributionSvg data={data.scoreDistribution} />
          </div>
        </div>

        <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6 lg:col-span-5 print:border-slate-300">
          <div>
            <h3 className="font-display text-base font-bold text-slate-900">
              Tỉ lệ đạt chuẩn học phần
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Tính trên các lượt thi đã hoàn thành và công bố
            </p>
          </div>
          <div className="my-4">
            <PassRateRingSvg passRate={data.passRate} totalAttempts={data.totalAttempts} />
          </div>
          <div className="border-t border-slate-100 pt-3 text-xs text-slate-500">
            Ngưỡng đạt mặc định: 5.0 / 10 điểm
          </div>
        </div>
      </section>

      {/* Charts Row 2: Trend, Top Students, Violations */}
      <section
        className={`grid gap-6 print-avoid-break ${
          printPreview ? 'grid-cols-1 md:grid-cols-2' : 'lg:grid-cols-12'
        } print:grid-cols-2`}
      >
        <div
          className={`rounded-xl border border-slate-200 bg-white p-6 print:border-slate-300 ${
            printPreview ? '' : 'lg:col-span-5'
          }`}
        >
          <h3 className="font-display text-base font-bold text-slate-900">
            Xu hướng điểm trung bình
          </h3>
          <p className="mt-0.5 text-xs text-slate-500">Biến động điểm qua các ngày thi gần nhất</p>
          <div className="mt-4">
            <ScoreTrendSvg data={data.trendSeries} />
          </div>
        </div>

        <div
          className={`rounded-xl border border-slate-200 bg-white p-6 print:border-slate-300 ${
            printPreview ? '' : 'lg:col-span-4'
          }`}
        >
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-bold text-slate-900">
              Học viên tiêu biểu
            </h3>
            <Award className="h-4 w-4 text-[#B11116]" aria-hidden="true" />
          </div>
          <div className="mt-4 divide-y divide-slate-100">
            {data.topStudents.length === 0 ? (
              <p className="py-6 text-sm text-slate-500">Chưa có dữ liệu xếp hạng.</p>
            ) : (
              data.topStudents.map((st, idx) => (
                <div key={st.studentId} className="flex items-center justify-between py-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-900">
                      {idx + 1}. {st.name}
                    </p>
                    <p className="text-xs text-slate-500">
                      {st.studentCode || 'Học viên'} · {st.attemptsCount} lượt thi
                    </p>
                  </div>
                  <span className="ml-3 font-mono-num text-sm font-bold text-[#B11116]">
                    {Number(st.avgScore10).toFixed(2)}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        <div
          className={`rounded-xl border border-slate-200 bg-white p-6 print:border-slate-300 ${
            printPreview ? 'md:col-span-2' : 'lg:col-span-3'
          } print:col-span-2`}
        >
          <h3 className="font-display text-base font-bold text-slate-900">
            Thống kê vi phạm
          </h3>
          <p className="mt-0.5 text-xs text-slate-500">Phân loại cảnh báo chống gian lận</p>
          <div className="mt-4 space-y-3">
            {data.violationBreakdown.length === 0 ? (
              <p className="py-6 text-sm text-slate-500">Không ghi nhận vi phạm nào.</p>
            ) : (
              data.violationBreakdown.map((v) => (
                <div key={v.type}>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-700">{v.label}</span>
                    <span className="ml-2 font-mono-num font-bold text-slate-900">{v.count}</span>
                  </div>
                  <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-[#B11116]"
                      style={{ width: `${Math.round((v.count / maxViolation) * 100)}%` }}
                    />
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </section>

      {/* Detailed Per-Exam Breakdown Table */}
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white print:border-slate-300 print-avoid-break">
        <div className="border-b border-slate-200 px-6 py-4">
          <h3 className="font-display text-base font-bold text-slate-900">
            Bảng tổng hợp số liệu theo từng đề thi
          </h3>
          <p className="mt-0.5 text-xs text-slate-500">
            Chi tiết số lượt làm bài, điểm trung bình, tỉ lệ đạt chuẩn và cảnh báo vi phạm
          </p>
        </div>
        {data.examBreakdown && data.examBreakdown.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3">Đề thi</th>
                  <th className="px-4 py-3">Lớp học phần</th>
                  <th className="px-4 py-3">Hình thức</th>
                  <th className="px-4 py-3 text-right">Lượt nộp</th>
                  <th className="px-4 py-3 text-right">Điểm TB</th>
                  <th className="px-4 py-3 text-right">Tỉ lệ đạt</th>
                  <th className="px-4 py-3 text-right">Vi phạm</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.examBreakdown.map((ex) => (
                  <tr key={ex.examId} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5">
                      <p className="font-semibold text-slate-900">{ex.title}</p>
                      <p className="text-[11px] text-slate-500">GV: {ex.teacherName}</p>
                    </td>
                    <td className="px-4 py-2.5 text-slate-700">
                      <span className="font-mono-num font-semibold">{ex.classCode}</span> — {ex.className}
                    </td>
                    <td className="px-4 py-2.5 text-slate-700">
                      {EXAM_TYPE_LABELS[ex.examType] || ex.examType}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono-num font-semibold text-slate-900">
                      {ex.attemptsCount}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono-num font-bold text-[#B11116]">
                      {ex.attemptsCount > 0 ? ex.avgScore10.toFixed(2) : '—'}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono-num text-slate-900">
                      {ex.attemptsCount > 0 ? `${ex.passRate}%` : '—'}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono-num text-slate-900">
                      {ex.violationCount}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="px-6 py-8 text-center text-xs text-slate-500">
            Chưa có dữ liệu đề thi để tổng hợp.
          </p>
        )}
      </section>

      {/* Signature Footer (Visible in Print Preview & Print Media) */}
      <footer
        className={`${printPreview ? 'grid' : 'hidden print:grid'} grid-cols-2 gap-8 border-t border-slate-300 pt-6 text-center text-xs text-slate-700 print-avoid-break`}
      >
        <div>
          <p className="font-bold text-slate-900">NGƯỜI LẬP BÁO CÁO</p>
          <p className="mt-1 text-[11px] text-slate-500">(Ký và ghi rõ họ tên)</p>
          <p className="mt-14 font-semibold text-slate-900">{user.name}</p>
        </div>
        <div>
          <p className="font-bold text-slate-900">PHÒNG KHẢO THÍ & ĐẢM BẢO CHẤT LƯỢNG</p>
          <p className="mt-1 text-[11px] text-slate-500">(Xác nhận số liệu)</p>
          <p className="mt-14 font-semibold text-slate-900">Trường Đại học Nghệ An</p>
        </div>
      </footer>
      </div>
    </div>
  );
}
