import { ChevronLeft, ChevronRight, MapPin, Plus, Trash2, X } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { apiRequest, formatViDateTime } from '../lib/api';
import type { CalendarEventItem, CalendarEventType, ClassItem, UserDTO } from '../types';

const TYPE_LABELS: Record<CalendarEventType, string> = {
  CLASS: 'Lịch học',
  EXAM: 'Lịch thi',
  REVIEW: 'Ôn tập',
  EVENT: 'Sự kiện',
};

const TYPE_STYLES: Record<CalendarEventType, string> = {
  CLASS: 'bg-slate-100 text-slate-800',
  EXAM: 'bg-[#FEF2F2] text-[#B11116] font-semibold',
  REVIEW: 'bg-amber-50 text-amber-800',
  EVENT: 'bg-blue-50 text-blue-900',
};

export function CalendarView({ user }: { user: UserDTO }) {
  const [events, setEvents] = useState<CalendarEventItem[]>([]);
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [monthCursor, setMonthCursor] = useState(() => new Date(2026, 10, 1)); // Nov 2026
  const [filterClassId, setFilterClassId] = useState<number | 'ALL'>('ALL');
  const [filterType, setFilterType] = useState<CalendarEventType | 'ALL'>('ALL');
  const [showCreate, setShowCreate] = useState(false);

  const [title, setTitle] = useState('');
  const [eventType, setEventType] = useState<CalendarEventType>('EXAM');
  const [classId, setClassId] = useState<number | ''>('');
  const [startAt, setStartAt] = useState('2026-11-30T08:00');
  const [location, setLocation] = useState('Phòng máy NAU');
  const [description, setDescription] = useState('');

  const loadData = useCallback(async () => {
    const [evRes, clsRes] = await Promise.all([
      apiRequest<{ events: CalendarEventItem[] }>('/api/calendar'),
      apiRequest<{ classes: ClassItem[] }>('/api/classes'),
    ]);
    setEvents(evRes.events);
    setClasses(clsRes.classes);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    await apiRequest('/api/calendar', {
      method: 'POST',
      body: JSON.stringify({
        title,
        eventType,
        classId: classId === '' ? null : Number(classId),
        startAt,
        endAt: startAt,
        location,
        description,
      }),
    });
    setShowCreate(false);
    setTitle('');
    await loadData();
  }

  async function handleDelete(id: number) {
    await apiRequest(`/api/calendar/${id}`, { method: 'DELETE' });
    await loadData();
  }

  const year = monthCursor.getFullYear();
  const month = monthCursor.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const firstWeekday = (new Date(year, month, 1).getDay() + 6) % 7; // Mon=0

  const filteredEvents = events.filter((ev) => {
    if (filterClassId !== 'ALL' && ev.classId !== filterClassId) return false;
    if (filterType !== 'ALL' && ev.eventType !== filterType) return false;
    return true;
  });

  const monthEvents = filteredEvents.filter((ev) => {
    const d = new Date(ev.startAt);
    return d.getFullYear() === year && d.getMonth() === month;
  });

  const monthLabel = new Intl.DateTimeFormat('vi-VN', {
    month: 'long',
    year: 'numeric',
  }).format(monthCursor);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setMonthCursor(new Date(year, month - 1, 1))}
            aria-label="Tháng trước"
            className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-white hover:bg-slate-50"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <h2 className="min-w-[160px] text-center font-display text-base font-bold capitalize text-slate-900">
            {monthLabel}
          </h2>
          <button
            type="button"
            onClick={() => setMonthCursor(new Date(year, month + 1, 1))}
            aria-label="Tháng sau"
            className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-white hover:bg-slate-50"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            aria-label="Lọc theo lớp học"
            value={filterClassId}
            onChange={(e) => setFilterClassId(e.target.value === 'ALL' ? 'ALL' : Number(e.target.value))}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 min-h-[40px]"
          >
            <option value="ALL">Tất cả lớp học</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.code} — {c.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Lọc theo loại sự kiện"
            value={filterType}
            onChange={(e) => setFilterType(e.target.value as CalendarEventType | 'ALL')}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 min-h-[40px]"
          >
            <option value="ALL">Mọi loại lịch</option>
            <option value="CLASS">Lịch học</option>
            <option value="EXAM">Lịch thi</option>
            <option value="REVIEW">Ôn tập</option>
            <option value="EVENT">Sự kiện</option>
          </select>

          {user.role !== 'STUDENT' && (
            <button
              type="button"
              onClick={() => setShowCreate(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#B11116] px-4 py-2 text-xs font-semibold text-white hover:bg-[#8F0D12] min-h-[40px]"
            >
              <Plus className="h-4 w-4" />
              <span>Thêm lịch</span>
            </button>
          )}
        </div>
      </div>

      {/* Desktop Calendar Grid */}
      <div className="hidden md:block overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50 text-center text-xs font-semibold text-slate-600">
          {['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map((d) => (
            <div key={d} className="py-2.5">
              {d}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7">
          {Array.from({ length: firstWeekday }).map((_, i) => (
            <div key={`empty-${i}`} className="min-h-[104px] border-b border-r border-slate-100 bg-slate-50/40 p-2" />
          ))}
          {Array.from({ length: daysInMonth }).map((_, idx) => {
            const dayNum = idx + 1;
            const dayEvents = monthEvents.filter((ev) => new Date(ev.startAt).getDate() === dayNum);
            return (
              <div key={dayNum} className="min-h-[104px] border-b border-r border-slate-100 p-2">
                <span className="font-mono-num text-xs font-semibold text-slate-500">{dayNum}</span>
                <div className="mt-1 space-y-1">
                  {dayEvents.map((ev) => (
                    <div
                      key={ev.id}
                      className={`rounded px-1.5 py-1 text-[11px] leading-tight ${TYPE_STYLES[ev.eventType]}`}
                    >
                      <p className="truncate font-semibold">{ev.title}</p>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Agenda List (All viewports) */}
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <h3 className="font-display text-sm font-bold text-slate-900">
          Danh sách sự kiện trong tháng ({monthEvents.length})
        </h3>
        <div className="mt-4 divide-y divide-slate-100">
          {monthEvents.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-500">
              Không có lịch học hoặc lịch thi trong tháng này.
            </p>
          ) : (
            monthEvents.map((ev) => (
              <div key={ev.id} className="flex items-start justify-between gap-4 py-3">
                <div>
                  <p className="text-xs font-medium text-slate-500">
                    {TYPE_LABELS[ev.eventType]} · {formatViDateTime(ev.startAt)}
                    {ev.className ? ` · ${ev.className}` : ''}
                  </p>
                  <p className="mt-0.5 text-sm font-bold text-slate-900">{ev.title}</p>
                  {ev.location && (
                    <p className="mt-0.5 inline-flex items-center gap-1 text-xs text-slate-600">
                      <MapPin className="h-3.5 w-3.5 text-[#B11116]" />
                      {ev.location}
                    </p>
                  )}
                </div>
                {user.role !== 'STUDENT' && (
                  <button
                    type="button"
                    onClick={() => handleDelete(ev.id)}
                    aria-label={`Xóa ${ev.title}`}
                    className="rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-[#B11116]"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      </div>

      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-display text-base font-bold text-slate-900">Thêm lịch học / thi</h3>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                aria-label="Đóng"
                className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="mt-4 space-y-3.5">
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
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Loại lịch</label>
                  <select
                    value={eventType}
                    onChange={(e) => setEventType(e.target.value as CalendarEventType)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="EXAM">Lịch thi</option>
                    <option value="CLASS">Lịch học</option>
                    <option value="REVIEW">Ôn tập</option>
                    <option value="EVENT">Sự kiện</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Lớp học phần</label>
                  <select
                    value={classId}
                    onChange={(e) => setClassId(e.target.value ? Number(e.target.value) : '')}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="">Toàn trường</option>
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.code}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Thời gian bắt đầu</label>
                <input
                  type="datetime-local"
                  required
                  value={startAt}
                  onChange={(e) => setStartAt(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Địa điểm / Phòng</label>
                <input
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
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
                  Lưu lịch
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
