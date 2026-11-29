import {
  BarChart3,
  Bell,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  LogOut,
  Menu,
  MessageSquare,
  Shield,
  UserCircle,
  Users,
  X,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { formatViDateTime } from '../lib/api';
import type { NotificationItem, UserDTO } from '../types';
import { PWAInstallButton } from './PWAInstallButton';

export type NavTabId =
  | 'dashboard'
  | 'exams'
  | 'grading'
  | 'classes'
  | 'assignments'
  | 'calendar'
  | 'groups'
  | 'admin'
  | 'profile';

interface NavItem {
  id: NavTabId;
  label: string;
  mobileLabel: string;
  icon: typeof BarChart3;
  roles?: Array<'ADMIN' | 'TEACHER' | 'STUDENT'>;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Thống kê', mobileLabel: 'Thống kê', icon: BarChart3 },
  { id: 'exams', label: 'Đề thi & Lịch sử', mobileLabel: 'Đề thi', icon: FileText },
  { id: 'grading', label: 'Chấm bài', mobileLabel: 'Chấm bài', icon: ClipboardCheck, roles: ['ADMIN', 'TEACHER'] },
  { id: 'classes', label: 'Lớp học', mobileLabel: 'Lớp học', icon: BookOpen },
  { id: 'assignments', label: 'Bài tập', mobileLabel: 'Bài tập', icon: CheckCircle2 },
  { id: 'calendar', label: 'Lịch học & Thi', mobileLabel: 'Lịch', icon: CalendarDays },
  { id: 'groups', label: 'Học nhóm', mobileLabel: 'Học nhóm', icon: MessageSquare },
  { id: 'admin', label: 'Quản trị', mobileLabel: 'Quản trị', icon: Shield, roles: ['ADMIN'] },
  { id: 'profile', label: 'Hồ sơ', mobileLabel: 'Hồ sơ', icon: UserCircle },
];

const ROLE_LABELS: Record<'ADMIN' | 'TEACHER' | 'STUDENT', string> = {
  ADMIN: 'Quản trị viên',
  TEACHER: 'Giảng viên',
  STUDENT: 'Học viên',
};

interface AppShellProps {
  user: UserDTO;
  activeTab: NavTabId;
  onSelectTab: (tab: NavTabId) => void;
  onLogout: () => void;
  notifications: NotificationItem[];
  onMarkAllRead: () => void;
  children: ReactNode;
}

export function AppShell({
  user,
  activeTab,
  onSelectTab,
  onLogout,
  notifications,
  onMarkAllRead,
  children,
}: AppShellProps) {
  const [notifOpen, setNotifOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const visibleItems = NAV_ITEMS.filter(
    (item) => !item.roles || item.roles.includes(user.role)
  );
  const unreadCount = notifications.filter((n) => !n.isRead).length;
  const activeItem = visibleItems.find((i) => i.id === activeTab) ?? visibleItems[0];

  // Primary 4 mobile bottom bar items
  const mobilePrimaryIds: NavTabId[] =
    user.role === 'STUDENT'
      ? ['dashboard', 'exams', 'assignments', 'groups']
      : ['dashboard', 'exams', 'grading', 'classes'];
  const mobilePrimaryItems = mobilePrimaryIds
    .map((id) => visibleItems.find((i) => i.id === id))
    .filter((i): i is NavItem => Boolean(i));

  return (
    <div className="min-h-screen bg-[#F9FAFB] text-slate-900 flex flex-col lg:flex-row print:block print:bg-white">
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-slate-200 bg-white print:hidden">
        <div className="flex items-center gap-3 border-b border-slate-200 px-5 py-4">
          <img
            src="/assets/aistudio/logo_2fa3994d.png"
            alt="Logo NAU"
            className="h-9 w-auto object-contain"
            referrerPolicy="no-referrer"
          />
          <div className="min-w-0">
            <p className="font-display text-base font-extrabold tracking-tight text-[#B11116] truncate">
              NAU ExamPro
            </p>
            <p className="text-[11px] text-slate-500 truncate">Đại học Nghệ An</p>
          </div>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4" aria-label="Điều hướng chính">
          {visibleItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`flex w-full items-center gap-3 rounded-lg px-3.5 py-2.5 text-sm font-medium transition-colors whitespace-nowrap min-h-[42px] ${
                  isActive
                    ? 'bg-[#B11116] text-white font-semibold'
                    : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-200 p-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#FEF2F2] text-sm font-bold text-[#B11116]">
              {user.name.slice(0, 1).toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-slate-900">{user.name}</p>
              <p className="truncate text-xs text-slate-500">
                {ROLE_LABELS[user.role]}
                {user.studentCode ? ` · ${user.studentCode}` : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:border-[#B11116]/40 hover:bg-[#FEF2F2] hover:text-[#B11116] min-h-[40px]"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Đăng xuất</span>
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex flex-1 flex-col lg:pl-64 print:pl-0">
        {/* Top Bar (compact 52px mobile, 64px desktop) */}
        <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm print:hidden">
          <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:h-16">
            <div className="flex items-center gap-3 min-w-0">
              <img
                src="/assets/aistudio/logo_2fa3994d.png"
                alt="Logo NAU"
                className="h-7 w-auto object-contain lg:hidden"
                referrerPolicy="no-referrer"
              />
              <div className="min-w-0">
                <h1 className="font-display text-base font-bold text-slate-900 truncate sm:text-lg">
                  {activeItem?.label}
                </h1>
              </div>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              <div className="hidden sm:block">
                <PWAInstallButton compact />
              </div>

              <div className="relative">
                <button
                  type="button"
                  onClick={() => setNotifOpen((prev) => !prev)}
                  aria-label="Thông báo"
                  aria-expanded={notifOpen}
                  className="relative flex h-11 w-11 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50"
                >
                  <Bell className="h-4 w-4" aria-hidden="true" />
                  {unreadCount > 0 && (
                    <span className="absolute -right-1 -top-1 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#B11116] px-1 font-mono-num text-[10px] font-bold text-white">
                      {unreadCount}
                    </span>
                  )}
                </button>

                {notifOpen && (
                  <div className="absolute right-0 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-xl border border-slate-200 bg-white p-4 shadow-xl z-40">
                    <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                      <p className="text-sm font-bold text-slate-900">Thông báo</p>
                      {unreadCount > 0 && (
                        <button
                          type="button"
                          onClick={onMarkAllRead}
                          className="text-xs font-semibold text-[#B11116] hover:underline"
                        >
                          Đánh dấu đã đọc
                        </button>
                      )}
                    </div>
                    <div className="mt-2 max-h-72 space-y-2 overflow-y-auto">
                      {notifications.length === 0 ? (
                        <p className="py-6 text-center text-xs text-slate-500">
                          Chưa có thông báo mới.
                        </p>
                      ) : (
                        notifications.map((n) => (
                          <button
                            key={n.id}
                            type="button"
                            onClick={() => {
                              setNotifOpen(false);
                              onSelectTab((n.linkTab as NavTabId) || 'dashboard');
                            }}
                            className={`w-full rounded-lg border p-2.5 text-left transition-colors ${
                              n.isRead
                                ? 'border-slate-100 bg-white hover:bg-slate-50'
                                : 'border-[#FECACA] bg-[#FEF2F2]/60 hover:bg-[#FEF2F2]'
                            }`}
                          >
                            <p className="text-xs font-semibold text-slate-900">{n.title}</p>
                            <p className="mt-0.5 text-xs text-slate-600">{n.message}</p>
                            <p className="mt-1 text-[11px] text-slate-400">
                              {formatViDateTime(n.createdAt)}
                            </p>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => onSelectTab('profile')}
                aria-label="Hồ sơ cá nhân"
                className="hidden sm:flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 min-h-[44px]"
              >
                <Users className="h-3.5 w-3.5 text-[#B11116]" aria-hidden="true" />
                <span className="max-w-[140px] truncate">{user.name}</span>
              </button>
            </div>
          </div>
        </header>

        {/* Main Viewport */}
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 pb-24 sm:px-6 lg:pb-8 print:max-w-none print:p-0">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Tab Bar (height ~60px) */}
      <nav
        aria-label="Thanh điều hướng di động"
        className="fixed bottom-0 left-0 right-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur-md lg:hidden pb-safe print:hidden"
      >
        <div className="grid grid-cols-5 items-center h-14">
          {mobilePrimaryItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onSelectTab(item.id);
                }}
                className={`flex h-full flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
                  isActive ? 'text-[#B11116] font-semibold' : 'text-slate-600'
                }`}
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
                <span className="truncate max-w-[72px]">{item.mobileLabel}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label="Mở menu đầy đủ"
            className={`flex h-full flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
              mobileMenuOpen ? 'text-[#B11116]' : 'text-slate-600'
            }`}
          >
            <Menu className="h-5 w-5" aria-hidden="true" />
            <span>Thêm</span>
          </button>
        </div>
      </nav>

      {/* Mobile Full Menu Sheet */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 bg-slate-950/40 lg:hidden print:hidden" role="dialog" aria-modal="true">
          <div className="absolute bottom-0 left-0 right-0 rounded-t-2xl bg-white p-5 pb-8 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <p className="text-sm font-bold text-slate-900">{user.name}</p>
                <p className="text-xs text-slate-500">
                  {ROLE_LABELS[user.role]} · {user.email}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Đóng menu"
                className="flex h-11 w-11 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2">
              {visibleItems.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      onSelectTab(item.id);
                    }}
                    className={`flex items-center gap-2.5 rounded-lg border px-3 py-3 text-left text-xs font-semibold min-h-[44px] ${
                      isActive
                        ? 'border-[#B11116] bg-[#FEF2F2] text-[#B11116]'
                        : 'border-slate-200 text-slate-700'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
            <div className="mt-4 flex items-center justify-between gap-3 border-t border-slate-100 pt-4">
              <PWAInstallButton compact />
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onLogout();
                }}
                className="inline-flex items-center gap-2 rounded-lg bg-[#B11116] px-4 py-2.5 text-xs font-semibold text-white min-h-[44px]"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                <span>Đăng xuất</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
