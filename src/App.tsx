import { useCallback, useEffect, useState } from 'react';
import { AppShell, type NavTabId } from './components/AppShell';
import { AuthScreen } from './components/AuthScreen';
import { OfflineIndicator } from './components/OfflineIndicator';
import { apiRequest, setAuthToken, setUnauthorizedHandler } from './lib/api';
import type { NotificationItem, UserDTO } from './types';
import { AdminView } from './views/AdminView';
import { AssignmentsView } from './views/AssignmentsView';
import { AttemptDetailView } from './views/AttemptDetailView';
import { CalendarView } from './views/CalendarView';
import { ClassesView } from './views/ClassesView';
import { DashboardView } from './views/DashboardView';
import { ExamRunnerView } from './views/ExamRunnerView';
import { ExamsView } from './views/ExamsView';
import { GradingView } from './views/GradingView';
import { ProfileView } from './views/ProfileView';
import { StudyGroupsView } from './views/StudyGroupsView';

export default function App() {
  const [user, setUser] = useState<UserDTO | null>(null);
  const [sessionNotice, setSessionNotice] = useState('');
  const [booting, setBooting] = useState(true);
  const [activeTab, setActiveTab] = useState<NavTabId>('dashboard');
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [runningAttemptId, setRunningAttemptId] = useState<number | null>(null);
  const [viewingAttemptId, setViewingAttemptId] = useState<number | null>(null);

  const loadNotifications = useCallback(async () => {
    try {
      const res = await apiRequest<{ notifications: NotificationItem[] }>('/api/notifications');
      setNotifications(res.notifications);
    } catch {
      // ignore if unauthenticated
    }
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setUser((prev) => {
        if (prev) {
          setSessionNotice('Phiên đăng nhập đã hết hạn hoặc không hợp lệ. Vui lòng đăng nhập lại.');
        }
        return null;
      });
      setRunningAttemptId(null);
      setViewingAttemptId(null);
    });
    return () => setUnauthorizedHandler(null);
  }, []);

  useEffect(() => {
    apiRequest<{ user: UserDTO | null }>('/api/auth/me')
      .then((res) => {
        if (res.user) {
          setUser(res.user);
          loadNotifications();
        } else {
          setUser(null);
        }
      })
      .catch(() => {
        setUser(null);
      })
      .finally(() => {
        setBooting(false);
      });
  }, [loadNotifications]);

  async function handleLogout() {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore logout network errors
    }
    setAuthToken(null);
    setSessionNotice('');
    setUser(null);
    setRunningAttemptId(null);
    setViewingAttemptId(null);
    setActiveTab('dashboard');
  }

  async function handleMarkAllRead() {
    await apiRequest('/api/notifications/read-all', { method: 'POST' });
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
  }

  if (booting) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-white text-sm text-slate-600">
        Đang khởi động NAU ExamPro...
      </div>
    );
  }

  if (!user) {
    return (
      <>
        <AuthScreen
          sessionNotice={sessionNotice}
          onAuthenticated={(loggedInUser) => {
            setSessionNotice('');
            setUser(loggedInUser);
            setActiveTab('dashboard');
            loadNotifications();
          }}
        />
        <OfflineIndicator />
      </>
    );
  }

  if (runningAttemptId !== null) {
    return (
      <>
        <ExamRunnerView
          attemptId={runningAttemptId}
          onSubmitted={(id) => {
            setRunningAttemptId(null);
            setViewingAttemptId(id);
            setActiveTab('exams');
            loadNotifications();
          }}
          onExit={() => {
            setRunningAttemptId(null);
            setActiveTab('exams');
          }}
        />
        <OfflineIndicator />
      </>
    );
  }

  return (
    <>
      <AppShell
        user={user}
        activeTab={activeTab}
        onSelectTab={(tab) => {
          setViewingAttemptId(null);
          setActiveTab(tab);
          loadNotifications();
        }}
        onLogout={handleLogout}
        notifications={notifications}
        onMarkAllRead={handleMarkAllRead}
      >
        {viewingAttemptId !== null ? (
          <AttemptDetailView
            attemptId={viewingAttemptId}
            onBack={() => setViewingAttemptId(null)}
          />
        ) : activeTab === 'dashboard' ? (
          <DashboardView user={user} onNavigate={(t) => setActiveTab(t)} />
        ) : activeTab === 'exams' ? (
          <ExamsView
            user={user}
            onStartAttempt={(id) => setRunningAttemptId(id)}
            onViewAttempt={(id) => setViewingAttemptId(id)}
          />
        ) : activeTab === 'grading' && user.role !== 'STUDENT' ? (
          <GradingView onViewAttempt={(id) => setViewingAttemptId(id)} />
        ) : activeTab === 'classes' ? (
          <ClassesView user={user} />
        ) : activeTab === 'assignments' ? (
          <AssignmentsView user={user} />
        ) : activeTab === 'calendar' ? (
          <CalendarView user={user} />
        ) : activeTab === 'groups' ? (
          <StudyGroupsView user={user} />
        ) : activeTab === 'admin' && user.role === 'ADMIN' ? (
          <AdminView currentUser={user} />
        ) : (
          <ProfileView user={user} onUserUpdated={setUser} />
        )}
      </AppShell>
      <OfflineIndicator />
    </>
  );
}
