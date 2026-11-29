import { ArrowRight, BookOpenCheck, ShieldCheck, Smartphone, UserPlus } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { apiRequest, setAuthToken } from '../lib/api';
import type { UserDTO } from '../types';
import { PWAInstallButton } from './PWAInstallButton';

interface AuthScreenProps {
  onAuthenticated: (user: UserDTO) => void;
  sessionNotice?: string;
}

const DEMO_ACCOUNTS = [
  {
    label: 'Quản trị viên',
    email: 'admin@nau.edu.vn',
    password: 'Admin@123',
    note: 'Quản lý hệ thống & người dùng',
  },
  {
    label: 'Giảng viên',
    email: 'teacher@nau.edu.vn',
    password: 'Teacher@123',
    note: 'Tạo đề, chấm tự luận & lớp học',
  },
  {
    label: 'Học viên',
    email: 'student@nau.edu.vn',
    password: 'Student@123',
    note: 'Làm bài thi, xem điểm & học nhóm',
  },
];

export function AuthScreen({ onAuthenticated, sessionNotice }: AuthScreenProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('student@nau.edu.vn');
  const [password, setPassword] = useState('Student@123');
  const [studentCode, setStudentCode] = useState('');
  const [department, setDepartment] = useState('Khoa Công nghệ Thông tin');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      if (mode === 'login') {
        const res = await apiRequest<{ user: UserDTO; token?: string }>('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email, password }),
        });
        if (res.token) setAuthToken(res.token);
        onAuthenticated(res.user);
      } else {
        const res = await apiRequest<{ user: UserDTO; token?: string }>('/api/auth/register', {
          method: 'POST',
          body: JSON.stringify({ name, email, password, studentCode, department }),
        });
        if (res.token) setAuthToken(res.token);
        onAuthenticated(res.user);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể xác thực tài khoản.');
    } finally {
      setLoading(false);
    }
  }

  function applyDemo(demoEmail: string, demoPassword: string) {
    setMode('login');
    setEmail(demoEmail);
    setPassword(demoPassword);
    setError('');
  }

  return (
    <div className="min-h-screen bg-white text-slate-900 flex flex-col">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-8 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3 whitespace-nowrap shrink-0">
            <img
              src="/assets/aistudio/logo_2fa3994d.png"
              alt="Logo Trường Đại học Nghệ An"
              className="h-9 w-auto object-contain"
              referrerPolicy="no-referrer"
            />
            <span className="font-display text-lg font-extrabold tracking-tight text-[#B11116]">
              NAU ExamPro
            </span>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <PWAInstallButton compact />
          </div>
        </div>
      </header>

      <main className="mx-auto grid w-full max-w-6xl flex-1 items-stretch gap-8 px-4 py-8 sm:px-6 lg:grid-cols-12 lg:py-12">
        <section className="flex flex-col justify-between rounded-2xl bg-[#B11116] p-8 text-white lg:col-span-6 lg:p-10">
          <div>
            <p className="text-sm font-medium text-red-100">
              Trường Đại học Nghệ An · Hệ thống Khảo thí Trực tuyến
            </p>
            <h1 className="mt-4 font-display text-3xl font-extrabold leading-tight tracking-tight text-balance sm:text-4xl">
              Nền tảng thi trắc nghiệm và tự luận chuẩn hóa cho giảng viên & sinh viên
            </h1>
            <p className="mt-4 max-w-xl text-base leading-relaxed text-red-50">
              Tổ chức kỳ thi bảo mật với giám sát chuyển tab thời gian thực, chấm điểm tự động
              nhiều đáp án, chấm tự luận chi tiết và học nhóm trực tuyến trên cả máy tính lẫn điện thoại.
            </p>
          </div>

          <div className="mt-8 grid gap-4 border-t border-white/20 pt-6 sm:grid-cols-3">
            <div>
              <BookOpenCheck className="h-5 w-5 text-red-100" aria-hidden="true" />
              <p className="mt-2 text-sm font-semibold">4 dạng câu hỏi</p>
              <p className="mt-0.5 text-xs text-red-100">Một/nhiều đáp án, đúng sai, tự luận</p>
            </div>
            <div>
              <ShieldCheck className="h-5 w-5 text-red-100" aria-hidden="true" />
              <p className="mt-2 text-sm font-semibold">Chống gian lận</p>
              <p className="mt-0.5 text-xs text-red-100">Giám sát toàn màn hình & vi phạm</p>
            </div>
            <div>
              <Smartphone className="h-5 w-5 text-red-100" aria-hidden="true" />
              <p className="mt-2 text-sm font-semibold">Hỗ trợ PWA</p>
              <p className="mt-0.5 text-xs text-red-100">Cài đặt mượt trên PC & di động</p>
            </div>
          </div>
        </section>

        <section className="flex flex-col justify-center rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 lg:col-span-6">
          <div className="flex items-center justify-between gap-4">
            <h2 className="font-display text-2xl font-bold text-slate-900">
              {mode === 'login' ? 'Đăng nhập hệ thống' : 'Đăng ký học viên'}
            </h2>
            <div className="inline-flex rounded-lg bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError('');
                }}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  mode === 'login'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Đăng nhập
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setError('');
                }}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  mode === 'register'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Đăng ký
              </button>
            </div>
          </div>

          {(error || sessionNotice) && (
            <div
              role="alert"
              className="mt-4 rounded-lg border border-red-200 bg-[#FEF2F2] px-4 py-3 text-sm font-medium text-[#991B1B]"
            >
              {error || sessionNotice}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            {mode === 'register' && (
              <>
                <div>
                  <label htmlFor="auth-name" className="block text-sm font-medium text-slate-700">
                    Họ và tên
                  </label>
                  <input
                    id="auth-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Nguyễn Văn An"
                    className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#B11116] focus:outline-none focus:ring-2 focus:ring-[#B11116]/20"
                  />
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="auth-code" className="block text-sm font-medium text-slate-700">
                      Mã sinh viên
                    </label>
                    <input
                      id="auth-code"
                      type="text"
                      value={studentCode}
                      onChange={(e) => setStudentCode(e.target.value)}
                      placeholder="NAU26012"
                      className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#B11116] focus:outline-none focus:ring-2 focus:ring-[#B11116]/20"
                    />
                  </div>
                  <div>
                    <label htmlFor="auth-dept" className="block text-sm font-medium text-slate-700">
                      Khoa / Đơn vị
                    </label>
                    <input
                      id="auth-dept"
                      type="text"
                      value={department}
                      onChange={(e) => setDepartment(e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#B11116] focus:outline-none focus:ring-2 focus:ring-[#B11116]/20"
                    />
                  </div>
                </div>
              </>
            )}

            <div>
              <label htmlFor="auth-email" className="block text-sm font-medium text-slate-700">
                Email Trường Đại học Nghệ An
              </label>
              <input
                id="auth-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@nau.edu.vn"
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#B11116] focus:outline-none focus:ring-2 focus:ring-[#B11116]/20"
              />
            </div>

            <div>
              <label htmlFor="auth-password" className="block text-sm font-medium text-slate-700">
                Mật khẩu
              </label>
              <input
                id="auth-password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#B11116] focus:outline-none focus:ring-2 focus:ring-[#B11116]/20"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#B11116] px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#8F0D12] disabled:opacity-60 min-h-[44px]"
            >
              {mode === 'login' ? (
                <>
                  <span>{loading ? 'Đang đăng nhập...' : 'Đăng nhập vào NAU ExamPro'}</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </>
              ) : (
                <>
                  <UserPlus className="h-4 w-4" aria-hidden="true" />
                  <span>{loading ? 'Đang tạo tài khoản...' : 'Tạo tài khoản Học viên'}</span>
                </>
              )}
            </button>
          </form>

          <div className="mt-7 border-t border-slate-200 pt-5">
            <p className="text-xs font-semibold text-slate-500">
              Tài khoản dùng thử nhanh (nhấp để điền thông tin):
            </p>
            <div className="mt-3 grid gap-2.5 sm:grid-cols-3">
              {DEMO_ACCOUNTS.map((acc) => {
                const isSelected = email === acc.email;
                return (
                  <button
                    key={acc.email}
                    type="button"
                    onClick={() => applyDemo(acc.email, acc.password)}
                    className={`rounded-lg border p-3 text-left transition-colors min-h-[44px] ${
                      isSelected
                        ? 'border-[#B11116] bg-[#FEF2F2]'
                        : 'border-slate-200 bg-slate-50 hover:border-slate-300 hover:bg-white'
                    }`}
                  >
                    <p className="text-xs font-bold text-slate-900">{acc.label}</p>
                    <p className="mt-0.5 truncate font-mono-num text-[11px] text-slate-600">
                      {acc.email}
                    </p>
                    <p className="mt-1 text-[11px] text-slate-500">{acc.note}</p>
                  </button>
                );
              })}
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
