import { BookOpen, Plus, UserCheck, UserMinus, UserPlus, Users, X } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { apiRequest } from '../lib/api';
import type { ClassItem, UserDTO } from '../types';

const CLASS_COLORS = ['#B11116', '#0F2952', '#9A3412', '#166534', '#475569'];

export function ClassesView({ user }: { user: UserDTO }) {
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [semester, setSemester] = useState('HK1 2026-2027');
  const [color, setColor] = useState('#B11116');
  const [error, setError] = useState('');

  // Roster drawer state
  const [rosterClass, setRosterClass] = useState<ClassItem | null>(null);
  const [enrolledStudents, setEnrolledStudents] = useState<
    Array<{ id: number; name: string; email: string; studentCode: string | null }>
  >([]);
  const [allStudents, setAllStudents] = useState<
    Array<{ id: number; name: string; email: string; studentCode: string | null }>
  >([]);

  const loadClasses = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const res = await apiRequest<{ classes: ClassItem[] }>('/api/classes');
      setClasses(res.classes);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Không thể tải danh sách lớp học phần.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadClasses();
  }, [loadClasses]);

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    setError('');
    const trimmedCode = code.trim().toUpperCase();
    const trimmedName = name.trim();
    if (!trimmedCode || trimmedName.length < 3) {
      setError('Mã lớp không được để trống và tên lớp tối thiểu 3 ký tự.');
      return;
    }
    setSubmitting(true);
    try {
      await apiRequest('/api/classes', {
        method: 'POST',
        body: JSON.stringify({
          code: trimmedCode,
          name: trimmedName,
          description: description.trim(),
          semester: semester.trim() || 'HK1 2026-2027',
          color,
        }),
      });
      setShowCreate(false);
      setCode('');
      setName('');
      setDescription('');
      await loadClasses();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tạo lớp học.');
    } finally {
      setSubmitting(false);
    }
  }

  async function openRoster(cls: ClassItem) {
    setRosterClass(cls);
    const res = await apiRequest<{
      enrolled: Array<{ id: number; name: string; email: string; studentCode: string | null }>;
      allStudents: Array<{ id: number; name: string; email: string; studentCode: string | null }>;
    }>(`/api/classes/${cls.id}/students`);
    setEnrolledStudents(res.enrolled);
    setAllStudents(res.allStudents);
  }

  async function handleEnrollToggle(classId: number, studentId: number, action: 'add' | 'remove') {
    await apiRequest(`/api/classes/${classId}/enroll`, {
      method: 'POST',
      body: JSON.stringify({ studentId, action }),
    });
    if (rosterClass) await openRoster(rosterClass);
    await loadClasses();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900">Lớp học phần</h2>
          <p className="text-xs text-slate-500">
            Quản lý lớp học, giảng viên phụ trách và danh sách sinh viên ghi danh
          </p>
        </div>

        {user.role !== 'STUDENT' && (
          <button
            type="button"
            onClick={() => {
              setError('');
              setShowCreate(true);
            }}
            className="inline-flex items-center gap-2 rounded-lg bg-[#B11116] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#8F0D12] min-h-[44px]"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Tạo lớp học mới</span>
          </button>
        )}
      </div>

      {loadError && (
        <div role="alert" className="rounded-lg border border-red-200 bg-[#FEF2F2] px-4 py-3 text-sm text-[#991B1B]">
          {loadError}
        </div>
      )}

      {loading ? (
        <div className="grid gap-4 md:grid-cols-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-44 animate-pulse rounded-xl border border-slate-200 bg-white" />
          ))}
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {classes.map((cls) => (
            <article
              key={cls.id}
              className="flex flex-col justify-between overflow-hidden rounded-xl border border-slate-200 bg-white"
            >
              <div className="h-2 w-full" style={{ backgroundColor: cls.color }} />
              <div className="flex flex-1 flex-col justify-between p-5">
                <div>
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span className="font-mono-num font-bold text-slate-800">{cls.code}</span>
                    <span>{cls.semester}</span>
                  </div>
                  <h3 className="mt-2 font-display text-base font-bold text-slate-900">
                    {cls.name}
                  </h3>
                  <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-slate-600">
                    {cls.description || 'Lớp học phần thuộc chương trình đào tạo Trường Đại học Nghệ An.'}
                  </p>
                </div>

                <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-3.5 text-xs">
                  <div className="text-slate-600">
                    <p className="font-medium text-slate-900">{cls.teacherName}</p>
                    <p className="font-mono-num text-slate-500">{cls.studentCount} học viên</p>
                  </div>

                  {user.role === 'STUDENT' ? (
                    <button
                      type="button"
                      onClick={() =>
                        handleEnrollToggle(cls.id, user.id, cls.isEnrolled ? 'remove' : 'add')
                      }
                      className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold min-h-[40px] ${
                        cls.isEnrolled
                          ? 'border border-emerald-200 bg-emerald-50 text-emerald-800'
                          : 'bg-[#B11116] text-white hover:bg-[#8F0D12]'
                      }`}
                    >
                      {cls.isEnrolled ? (
                        <>
                          <UserCheck className="h-3.5 w-3.5" />
                          <span>Đã ghi danh</span>
                        </>
                      ) : (
                        <>
                          <BookOpen className="h-3.5 w-3.5" />
                          <span>Ghi danh</span>
                        </>
                      )}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => openRoster(cls)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 min-h-[40px]"
                    >
                      <Users className="h-3.5 w-3.5" />
                      <span>Học viên</span>
                    </button>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Create Class Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-display text-lg font-bold text-slate-900">Tạo lớp học phần</h3>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                aria-label="Đóng"
                className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {error && (
              <div className="mt-3 rounded-lg bg-[#FEF2F2] p-3 text-xs font-semibold text-[#991B1B]">
                {error}
              </div>
            )}
            <form onSubmit={handleCreate} className="mt-4 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Mã lớp</label>
                  <input
                    type="text"
                    required
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    placeholder="IT402"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Học kỳ</label>
                  <input
                    type="text"
                    value={semester}
                    onChange={(e) => setSemester(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Tên lớp học</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Phát triển Ứng dụng Web Nâng cao"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Mô tả</label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <span className="block text-xs font-semibold text-slate-700">Màu nhận diện lớp</span>
                <div className="mt-2 flex items-center gap-2.5">
                  {CLASS_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setColor(c)}
                      aria-label={`Chọn màu ${c}`}
                      className={`h-8 w-8 rounded-full border-2 ${
                        color === c ? 'border-slate-900 scale-110' : 'border-transparent'
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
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
                  disabled={submitting}
                  className="rounded-lg bg-[#B11116] px-4 py-2 text-xs font-semibold text-white hover:bg-[#8F0D12] disabled:opacity-60 min-h-[40px]"
                >
                  {submitting ? 'Đang lưu...' : 'Lưu lớp học'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Manage Roster Modal */}
      {rosterClass && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-xl max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="font-display text-base font-bold text-slate-900">
                  Danh sách học viên — {rosterClass.code}
                </h3>
                <p className="text-xs text-slate-500">{rosterClass.name}</p>
              </div>
              <button
                type="button"
                onClick={() => setRosterClass(null)}
                aria-label="Đóng"
                className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 divide-y divide-slate-100">
              {allStudents.map((st) => {
                const isEnrolled = enrolledStudents.some((e) => e.id === st.id);
                return (
                  <div key={st.id} className="flex items-center justify-between py-2.5">
                    <div>
                      <p className="text-sm font-semibold text-slate-900">{st.name}</p>
                      <p className="text-xs text-slate-500">
                        {st.studentCode || 'SV'} · {st.email}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        handleEnrollToggle(rosterClass.id, st.id, isEnrolled ? 'remove' : 'add')
                      }
                      className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold min-h-[36px] ${
                        isEnrolled
                          ? 'border border-red-200 bg-[#FEF2F2] text-[#B11116]'
                          : 'border border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {isEnrolled ? (
                        <>
                          <UserMinus className="h-3.5 w-3.5" />
                          <span>Rút khỏi lớp</span>
                        </>
                      ) : (
                        <>
                          <UserPlus className="h-3.5 w-3.5" />
                          <span>Ghi danh</span>
                        </>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
