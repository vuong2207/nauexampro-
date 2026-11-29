import { KeyRound, Save } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { apiRequest } from '../lib/api';
import type { UserDTO } from '../types';

export function ProfileView({
  user,
  onUserUpdated,
}: {
  user: UserDTO;
  onUserUpdated: (user: UserDTO) => void;
}) {
  const [name, setName] = useState(user.name);
  const [studentCode, setStudentCode] = useState(user.studentCode || '');
  const [department, setDepartment] = useState(user.department || '');
  const [phone, setPhone] = useState(user.phone || '');
  const [bio, setBio] = useState(user.bio || '');
  const [profileMsg, setProfileMsg] = useState('');
  const [profileErr, setProfileErr] = useState('');

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [pwMsg, setPwMsg] = useState('');
  const [pwErr, setPwErr] = useState('');

  async function handleSaveProfile(e: FormEvent) {
    e.preventDefault();
    setProfileMsg('');
    setProfileErr('');
    try {
      const res = await apiRequest<{ user: UserDTO }>('/api/auth/profile', {
        method: 'PUT',
        body: JSON.stringify({ name, studentCode, department, phone, bio }),
      });
      onUserUpdated(res.user);
      setProfileMsg('Đã cập nhật hồ sơ cá nhân.');
    } catch (err) {
      setProfileErr(err instanceof Error ? err.message : 'Không thể cập nhật hồ sơ.');
    }
  }

  async function handleChangePassword(e: FormEvent) {
    e.preventDefault();
    setPwMsg('');
    setPwErr('');
    try {
      await apiRequest('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setCurrentPassword('');
      setNewPassword('');
      setPwMsg('Đã đổi mật khẩu thành công.');
    } catch (err) {
      setPwErr(err instanceof Error ? err.message : 'Không thể đổi mật khẩu.');
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      <form
        onSubmit={handleSaveProfile}
        className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7"
      >
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900">Thông tin cá nhân</h2>
          <p className="text-xs text-slate-500">
            Email đăng nhập: <span className="font-mono-num">{user.email}</span> · Vai trò:{' '}
            <strong>{user.role}</strong>
          </p>
        </div>

        {profileMsg && (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800">
            {profileMsg}
          </div>
        )}
        {profileErr && (
          <div className="rounded-lg border border-red-200 bg-[#FEF2F2] px-4 py-2.5 text-xs font-semibold text-[#991B1B]">
            {profileErr}
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700">Họ và tên</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">Mã sinh viên / CB</label>
            <input
              type="text"
              value={studentCode}
              onChange={(e) => setStudentCode(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm font-mono-num"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">Số điện thoại</label>
            <input
              type="text"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm font-mono-num"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700">Khoa / Lớp hành chính</label>
            <input
              type="text"
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700">Giới thiệu bản thân</label>
            <textarea
              rows={3}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm"
            />
          </div>
        </div>

        <button
          type="submit"
          className="inline-flex items-center gap-2 rounded-lg bg-[#B11116] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#8F0D12] min-h-[42px]"
        >
          <Save className="h-4 w-4" />
          <span>Lưu hồ sơ</span>
        </button>
      </form>

      <form
        onSubmit={handleChangePassword}
        className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 lg:col-span-5 self-start"
      >
        <div className="flex items-center gap-2">
          <KeyRound className="h-5 w-5 text-[#B11116]" aria-hidden="true" />
          <h2 className="font-display text-lg font-bold text-slate-900">Đổi mật khẩu</h2>
        </div>

        {pwMsg && (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800">
            {pwMsg}
          </div>
        )}
        {pwErr && (
          <div className="rounded-lg border border-red-200 bg-[#FEF2F2] px-4 py-2.5 text-xs font-semibold text-[#991B1B]">
            {pwErr}
          </div>
        )}

        <div>
          <label className="block text-xs font-semibold text-slate-700">Mật khẩu hiện tại</label>
          <input
            type="password"
            required
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700">Mật khẩu mới</label>
          <input
            type="password"
            required
            minLength={6}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm"
          />
        </div>

        <button
          type="submit"
          className="w-full rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 min-h-[42px]"
        >
          Cập nhật mật khẩu
        </button>
      </form>
    </div>
  );
}
