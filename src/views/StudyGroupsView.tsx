import { Check, Copy, Lock, MessageSquare, Plus, Send, Unlock, X } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { apiRequest, formatViDateTime } from '../lib/api';
import type { ClassItem, StudyGroupItem, StudyMessageItem, UserDTO } from '../types';

export function StudyGroupsView({ user }: { user: UserDTO }) {
  const [groups, setGroups] = useState<StudyGroupItem[]>([]);
  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [activeGroupId, setActiveGroupId] = useState<number | null>(null);
  const [messages, setMessages] = useState<StudyMessageItem[]>([]);
  const [msgText, setMsgText] = useState('');
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [error, setError] = useState('');

  // Create modal
  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [classId, setClassId] = useState<number | ''>('');
  const [isPrivate, setIsPrivate] = useState(false);

  const loadGroups = useCallback(async () => {
    const [gRes, cRes] = await Promise.all([
      apiRequest<{ groups: StudyGroupItem[] }>('/api/study-groups'),
      apiRequest<{ classes: ClassItem[] }>('/api/classes'),
    ]);
    setGroups(gRes.groups);
    setClasses(cRes.classes);
    if (gRes.groups.length > 0 && activeGroupId === null) {
      const memberGroup = gRes.groups.find((g) => g.isMember) ?? gRes.groups[0];
      setActiveGroupId(memberGroup.id);
    }
  }, [activeGroupId]);

  useEffect(() => {
    loadGroups();
  }, [loadGroups]);

  const loadMessages = useCallback(async (groupId: number) => {
    try {
      const res = await apiRequest<{ messages: StudyMessageItem[] }>(
        `/api/study-groups/${groupId}/messages`
      );
      setMessages(res.messages);
    } catch {
      setMessages([]);
    }
  }, []);

  // Real-time polling chat every 3 seconds
  useEffect(() => {
    if (!activeGroupId) return;
    loadMessages(activeGroupId);
    const timer = window.setInterval(() => {
      loadMessages(activeGroupId);
    }, 3000);
    return () => window.clearInterval(timer);
  }, [activeGroupId, loadMessages]);

  async function handleJoinByCode(e: FormEvent) {
    e.preventDefault();
    setError('');
    try {
      const res = await apiRequest<{ groupId: number }>('/api/study-groups/join', {
        method: 'POST',
        body: JSON.stringify({ joinCode: joinCodeInput }),
      });
      setJoinCodeInput('');
      await loadGroups();
      setActiveGroupId(res.groupId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Mã phòng không hợp lệ.');
    }
  }

  async function handleCreateGroup(e: FormEvent) {
    e.preventDefault();
    setError('');
    const res = await apiRequest<{ id: number }>('/api/study-groups', {
      method: 'POST',
      body: JSON.stringify({
        name,
        description,
        classId: classId === '' ? null : Number(classId),
        isPrivate,
      }),
    });
    setShowCreate(false);
    setName('');
    setDescription('');
    await loadGroups();
    setActiveGroupId(res.id);
  }

  async function handleSendMessage(e: FormEvent) {
    e.preventDefault();
    if (!activeGroupId || !msgText.trim()) return;
    const text = msgText.trim();
    setMsgText('');
    await apiRequest(`/api/study-groups/${activeGroupId}/messages`, {
      method: 'POST',
      body: JSON.stringify({ content: text }),
    });
    await loadMessages(activeGroupId);
  }

  const activeGroup = groups.find((g) => g.id === activeGroupId) ?? null;

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <form onSubmit={handleJoinByCode} className="flex items-center gap-2">
          <input
            type="text"
            value={joinCodeInput}
            onChange={(e) => setJoinCodeInput(e.target.value)}
            placeholder="Nhập mã phòng (VD: DB204VIP)"
            className="w-56 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs uppercase font-mono-num min-h-[40px]"
          />
          <button
            type="submit"
            className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 min-h-[40px]"
          >
            Vào bằng mã
          </button>
        </form>

        <button
          type="button"
          onClick={() => setShowCreate(true)}
          className="inline-flex items-center gap-2 rounded-lg bg-[#B11116] px-4 py-2 text-xs font-semibold text-white hover:bg-[#8F0D12] self-start min-h-[40px]"
        >
          <Plus className="h-4 w-4" />
          <span>Tạo phòng học nhóm</span>
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-[#FEF2F2] px-4 py-2.5 text-xs font-semibold text-[#991B1B]">
          {error}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Rooms List */}
        <aside className="rounded-xl border border-slate-200 bg-white p-4 lg:col-span-4">
          <h2 className="font-display text-sm font-bold text-slate-900">
            Phòng học nhóm ({groups.length})
          </h2>
          <div className="mt-3 space-y-2">
            {groups.map((g) => {
              const isSelected = g.id === activeGroupId;
              return (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => setActiveGroupId(g.id)}
                  className={`w-full rounded-lg border p-3 text-left transition-colors ${
                    isSelected
                      ? 'border-[#B11116] bg-[#FEF2F2]'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-xs font-bold text-slate-900">{g.name}</span>
                    {g.isPrivate ? (
                      <Lock className="h-3.5 w-3.5 shrink-0 text-slate-500" aria-hidden="true" />
                    ) : (
                      <Unlock className="h-3.5 w-3.5 shrink-0 text-emerald-700" aria-hidden="true" />
                    )}
                  </div>
                  <p className="mt-1 text-[11px] text-slate-500">
                    {g.className || 'Chung'} · Mã: <span className="font-mono-num">{g.joinCode}</span> ·{' '}
                    {g.memberCount} thành viên
                  </p>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Chat Workspace */}
        <section className="flex flex-col rounded-xl border border-slate-200 bg-white lg:col-span-8 min-h-[460px] max-h-[68vh]">
          {!activeGroup ? (
            <div className="flex flex-1 items-center justify-center p-8 text-sm text-slate-500">
              Chọn hoặc tạo một phòng học nhóm để bắt đầu trao đổi.
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
                <div>
                  <h3 className="font-display text-base font-bold text-slate-900">
                    {activeGroup.name}
                  </h3>
                  <p className="text-xs text-slate-500">{activeGroup.description}</p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(activeGroup.joinCode).catch(() => {});
                    setCopiedId(activeGroup.id);
                    window.setTimeout(() => setCopiedId(null), 2000);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 font-mono-num text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  {copiedId === activeGroup.id ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-700" />
                      <span>Đã sao chép {activeGroup.joinCode}</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>Mã phòng: {activeGroup.joinCode}</span>
                    </>
                  )}
                </button>
              </div>

              <div className="flex-1 space-y-3 overflow-y-auto p-5">
                {messages.length === 0 ? (
                  <div className="flex h-full flex-col items-center justify-center py-10 text-center text-xs text-slate-400">
                    <MessageSquare className="mb-2 h-6 w-6 text-slate-300" />
                    <span>Chưa có tin nhắn nào. Hãy gửi lời chào đầu tiên!</span>
                  </div>
                ) : (
                  messages.map((m) => {
                    const isMine = m.userId === user.id;
                    return (
                      <div
                        key={m.id}
                        className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                      >
                        <span className="mb-1 text-[11px] text-slate-500">
                          {m.userName} · {formatViDateTime(m.createdAt)}
                        </span>
                        <div
                          className={`max-w-[80%] rounded-xl px-4 py-2.5 text-sm ${
                            isMine
                              ? 'bg-[#B11116] text-white'
                              : 'border border-slate-200 bg-slate-50 text-slate-900'
                          }`}
                        >
                          {m.content}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              <form
                onSubmit={handleSendMessage}
                className="flex items-center gap-2 border-t border-slate-200 p-3"
              >
                <input
                  type="text"
                  value={msgText}
                  onChange={(e) => setMsgText(e.target.value)}
                  placeholder="Nhập tin nhắn thảo luận..."
                  className="flex-1 rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#B11116] focus:outline-none"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#B11116] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#8F0D12] min-h-[42px]"
                >
                  <Send className="h-4 w-4" />
                  <span>Gửi</span>
                </button>
              </form>
            </>
          )}
        </section>
      </div>

      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-display text-base font-bold text-slate-900">Tạo phòng học nhóm</h3>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                aria-label="Đóng"
                className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleCreateGroup} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700">Tên phòng học</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Lớp học liên quan</label>
                <select
                  value={classId}
                  onChange={(e) => setClassId(e.target.value ? Number(e.target.value) : '')}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="">Không gắn lớp cụ thể</option>
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code} — {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">Mô tả ngắn</label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isPrivate}
                  onChange={(e) => setIsPrivate(e.target.checked)}
                  className="h-4 w-4 accent-[#B11116]"
                />
                Phòng riêng tư (chỉ vào được bằng mã phòng)
              </label>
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
                  Tạo phòng
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
