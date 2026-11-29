import { KeyRound, Lock, Save, Unlock, X } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { apiRequest, formatViDateTime } from '../lib/api';
import type { AuditLogItem, SystemSettingsDTO, UserDTO, UserRole } from '../types';

export function AdminView({ currentUser }: { currentUser: UserDTO }) {
  const [subTab, setSubTab] = useState<'users' | 'settings' | 'audit'>('users');
  const [users, setUsers] = useState<UserDTO[]>([]);
  const [settings, setSettings] = useState<SystemSettingsDTO | null>(null);
  const [logs, setLogs] = useState<AuditLogItem[]>([]);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  // Reset Password Modal
  const [resetTarget, setResetTarget] = useState<UserDTO | null>(null);
  const [newPassword, setNewPassword] = useState('');

  const loadAll = useCallback(async () => {
    const [uRes, sRes, lRes] = await Promise.all([
      apiRequest<{ users: UserDTO[] }>('/api/admin/users'),
      apiRequest<{ settings: SystemSettingsDTO }>('/api/admin/settings'),
      apiRequest<{ logs: AuditLogItem[] }>('/api/admin/audit-logs'),
    ]);
    setUsers(uRes.users);
    setSettings(sRes.settings);
    setLogs(lRes.logs);
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function handleToggleLock(u: UserDTO) {
    setError('');
    setNotice('');
    try {
      await apiRequest(`/api/admin/users/${u.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isLocked: !u.isLocked }),
      });
      setNotice(`${!u.isLocked ? 'Đã khóa' : 'Đã mở khóa'} tài khoản ${u.email}.`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Thao tác thất bại.');
    }
  }

  async function handleRoleChange(u: UserDTO, role: UserRole) {
    setError('');
    setNotice('');
    try {
      await apiRequest(`/api/admin/users/${u.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ role }),
      });
      setNotice(`Đã cập nhật vai trò của ${u.email} thành ${role}.`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể đổi vai trò.');
    }
  }

  async function handleResetPassword(e: FormEvent) {
    e.preventDefault();
    if (!resetTarget) return;
    setError('');
    try {
      await apiRequest(`/api/admin/users/${resetTarget.id}/reset-password`, {
        method: 'POST',
        body: JSON.stringify({ newPassword }),
      });
      setNotice(`Đã đặt lại mật khẩu cho ${resetTarget.email}.`);
      setResetTarget(null);
      setNewPassword('');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể đặt lại mật khẩu.');
    }
  }

  async function handleSaveSettings(e: FormEvent) {
    e.preventDefault();
    if (!settings) return;
    setError('');
    await apiRequest('/api/admin/settings', {
      method: 'PUT',
      body: JSON.stringify(settings),
    });
    setNotice('Đã lưu cấu hình hệ thống.');
    await loadAll();
  }

  return (
    <div className="space-y-6">
      <div className="inline-flex rounded-lg bg-slate-100 p-1">
        <button
          type="button"
          onClick={() => setSubTab('users')}
          className={`rounded-md px-4 py-2 text-xs font-semibold transition-colors min-h-[40px] ${
            subTab === 'users' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
          }`}
        >
          Người dùng ({users.length})
        </button>
        <button
          type="button"
          onClick={() => setSubTab('settings')}
          className={`rounded-md px-4 py-2 text-xs font-semibold transition-colors min-h-[40px] ${
            subTab === 'settings' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
          }`}
        >
          Cấu hình hệ thống
        </button>
        <button
          type="button"
          onClick={() => setSubTab('audit')}
          className={`rounded-md px-4 py-2 text-xs font-semibold transition-colors min-h-[40px] ${
            subTab === 'audit' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
          }`}
        >
          Nhật ký thao tác ({logs.length})
        </button>
      </div>

      {notice && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800">
          {notice}
        </div>
      )}
      {error && (
        <div className="rounded-lg border border-red-200 bg-[#FEF2F2] px-4 py-3 text-xs font-semibold text-[#991B1B]">
          {error}
        </div>
      )}

      {subTab === 'users' && (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3">Họ tên & Email</th>
                  <th className="px-4 py-3">Mã số / Khoa</th>
                  <th className="px-4 py-3">Vai trò</th>
                  <th className="px-4 py-3">Trạng thái</th>
                  <th className="px-4 py-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900">{u.name}</p>
                      <p className="font-mono-num text-xs text-slate-500">{u.email}</p>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {u.studentCode || '—'} · {u.department || 'NAU'}
                    </td>
                    <td className="px-4 py-3">
                      <select
                        aria-label={`Vai trò của ${u.name}`}
                        disabled={u.id === currentUser.id}
                        value={u.role}
                        onChange={(e) => handleRoleChange(u, e.target.value as UserRole)}
                        className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold disabled:opacity-60"
                      >
                        <option value="ADMIN">ADMIN</option>
                        <option value="TEACHER">TEACHER</option>
                        <option value="STUDENT">STUDENT</option>
                      </select>
                    </td>
                    <td className="px-4 py-3 text-xs font-semibold">
                      {u.isLocked ? (
                        <span className="text-[#B11116]">Đã khóa</span>
                      ) : (
                        <span className="text-emerald-700">Hoạt động</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setResetTarget(u);
                            setNewPassword('');
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          <KeyRound className="h-3.5 w-3.5" />
                          <span>Đặt lại MK</span>
                        </button>
                        {u.id !== currentUser.id && (
                          <button
                            type="button"
                            onClick={() => handleToggleLock(u)}
                            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold ${
                              u.isLocked
                                ? 'border border-emerald-200 bg-emerald-50 text-emerald-800'
                                : 'border border-red-200 bg-[#FEF2F2] text-[#B11116]'
                            }`}
                          >
                            {u.isLocked ? (
                              <>
                                <Unlock className="h-3.5 w-3.5" />
                                <span>Mở khóa</span>
                              </>
                            ) : (
                              <>
                                <Lock className="h-3.5 w-3.5" />
                                <span>Khóa</span>
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === 'settings' && settings && (
        <form
          onSubmit={handleSaveSettings}
          className="max-w-2xl space-y-5 rounded-xl border border-slate-200 bg-white p-6"
        >
          <div>
            <label className="block text-xs font-semibold text-slate-700">Tên hệ thống</label>
            <input
              type="text"
              value={settings.siteName}
              onChange={(e) => setSettings({ ...settings, siteName: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm"
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Ngưỡng vi phạm mặc định
              </label>
              <input
                type="number"
                min={1}
                value={settings.defaultMaxViolations}
                onChange={(e) =>
                  setSettings({ ...settings, defaultMaxViolations: Number(e.target.value) })
                }
                className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm font-mono-num"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Điểm đạt mặc định (/10)
              </label>
              <input
                type="number"
                step="0.5"
                min={0}
                max={10}
                value={settings.defaultPassScore}
                onChange={(e) =>
                  setSettings({ ...settings, defaultPassScore: Number(e.target.value) })
                }
                className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm font-mono-num"
              />
            </div>
          </div>

          <div className="space-y-3 text-xs font-medium text-slate-700">
            <label className="flex items-center gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.allowSelfRegistration}
                onChange={(e) =>
                  setSettings({ ...settings, allowSelfRegistration: e.target.checked })
                }
                className="h-4 w-4 accent-[#B11116]"
              />
              Cho phép sinh viên tự đăng ký tài khoản
            </label>
            <label className="flex items-center gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.requireFullscreenExam}
                onChange={(e) =>
                  setSettings({ ...settings, requireFullscreenExam: e.target.checked })
                }
                className="h-4 w-4 accent-[#B11116]"
              />
              Bật giám sát thoát toàn màn hình khi thi
            </label>
          </div>

          <button
            type="submit"
            className="inline-flex items-center gap-2 rounded-lg bg-[#B11116] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#8F0D12] min-h-[42px]"
          >
            <Save className="h-4 w-4" />
            <span>Lưu cấu hình</span>
          </button>
        </form>
      )}

      {subTab === 'audit' && (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-3">Thời gian</th>
                  <th className="px-4 py-3">Người thực hiện</th>
                  <th className="px-4 py-3">Hành động</th>
                  <th className="px-4 py-3">Đối tượng</th>
                  <th className="px-4 py-3">Chi tiết</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {logs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 font-mono-num text-slate-500 whitespace-nowrap">
                      {formatViDateTime(log.createdAt)}
                    </td>
                    <td className="px-4 py-2.5 font-medium text-slate-900">{log.actorEmail}</td>
                    <td className="px-4 py-2.5 font-mono-num font-semibold text-[#B11116]">
                      {log.action}
                    </td>
                    <td className="px-4 py-2.5 font-mono-num text-slate-600">
                      {log.targetType} #{log.targetId}
                    </td>
                    <td className="px-4 py-2.5 text-slate-700">{log.details}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {resetTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-display text-base font-bold text-slate-900">
                Đặt lại mật khẩu
              </h3>
              <button
                type="button"
                onClick={() => setResetTarget(null)}
                aria-label="Đóng"
                className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleResetPassword} className="mt-4 space-y-4">
              <p className="text-xs text-slate-600">
                Tài khoản: <strong>{resetTarget.email}</strong>
              </p>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Mật khẩu mới</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Tối thiểu 6 ký tự"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setResetTarget(null)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[#B11116] px-4 py-2 text-xs font-semibold text-white hover:bg-[#8F0D12]"
                >
                  Cập nhật
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
