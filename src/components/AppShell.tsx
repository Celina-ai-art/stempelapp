import { useEffect } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { DemoBanner } from './DemoBanner';
import { MobileNav, MobileTopbar } from './MobileChrome';
import { Sidebar } from './Sidebar';

export function AppShell() {
  const location = useLocation();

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

  return (
    <div className="app-shell">
      <Sidebar />
      <div className="app-main">
        <MobileTopbar />
        <main className="app-content">
          <DemoBanner />
          <Outlet />
        </main>
      </div>
      <MobileNav />
    </div>
  );
}
