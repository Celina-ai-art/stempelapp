import { useEffect } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { MobileNav, MobileTopbar } from './MobileChrome';
import { NotificationCenter } from './NotificationCenter';
import { WorkReminders } from './WorkReminders';
import { Sidebar } from './Sidebar';

export function AppShell() {
  const location = useLocation();
  const { state, syncVacationRequests } = useApp();
  const { user } = useAuth();
  const hasVacationRequests = state.vacationRequests.length > 0;
  const shouldSyncVacations = Boolean(user) || hasVacationRequests;

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [location.pathname]);

  // Hält schwebende Elemente (Mobile-Navigation, Dialoge, Toasts) auch dann
  // im sichtbaren Bereich, wenn mobile Browserleisten den Layout-Viewport
  // größer als den sichtbaren Viewport machen.
  useEffect(() => {
    const viewport = window.visualViewport;
    const updateGap = () => {
      const gap = viewport
        ? Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop)
        : 0;
      document.documentElement.style.setProperty('--vv-bottom-gap', `${Math.round(gap)}px`);
    };
    updateGap();
    window.addEventListener('resize', updateGap);
    viewport?.addEventListener('resize', updateGap);
    viewport?.addEventListener('scroll', updateGap);
    return () => {
      window.removeEventListener('resize', updateGap);
      viewport?.removeEventListener('resize', updateGap);
      viewport?.removeEventListener('scroll', updateGap);
      document.documentElement.style.removeProperty('--vv-bottom-gap');
    };
  }, []);

  // Urlaubsanträge automatisch mit dem Server abgleichen (z. B. nachdem eine
  // Genehmigung über den E-Mail-Link erfolgt ist), sobald die App geöffnet
  // oder wieder in den Vordergrund geholt wird.
  useEffect(() => {
    if (!shouldSyncVacations) return;
    void syncVacationRequests();
    const onFocus = () => {
      void syncVacationRequests();
    };
    const timer = window.setInterval(() => {
      void syncVacationRequests();
    }, 60000);
    window.addEventListener('focus', onFocus);
    window.addEventListener('stempel:vacations-updated', onFocus);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('stempel:vacations-updated', onFocus);
    };
  }, [shouldSyncVacations, syncVacationRequests]);

  return (
    <div className="app-shell">
      <Sidebar />
      <div className="app-main">
        <MobileTopbar />
        <main className="app-content">
          <Outlet />
        </main>
      </div>
      <MobileNav />
      <NotificationCenter />
      <WorkReminders />
    </div>
  );
}
