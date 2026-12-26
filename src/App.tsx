import { useEffect } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/AppShell';
import { AppProvider, useApp } from './context/AppContext';
import { ToastProvider } from './context/ToastContext';
import { resolveTheme } from './lib/theme';
import { AbsencesScreen } from './screens/AbsencesScreen';
import { ApprovalScreen } from './screens/ApprovalScreen';
import { HomeScreen } from './screens/HomeScreen';
import { MoreScreen } from './screens/MoreScreen';
import { NotFoundScreen } from './screens/NotFoundScreen';
import { ProjectsScreen } from './screens/ProjectsScreen';
import { ReportsScreen } from './screens/ReportsScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { TimesScreen } from './screens/TimesScreen';

function ThemeSync() {
  const { state } = useApp();

  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const resolved = resolveTheme(state.settings.theme, media.matches);
      document.documentElement.dataset.theme = resolved;
      document.documentElement.style.colorScheme = resolved;
      const meta = document.querySelector('meta[name="theme-color"]');
      if (meta) meta.setAttribute('content', resolved === 'dark' ? '#0c0d11' : '#111218');
    };
    apply();
    if (state.settings.theme !== 'system') return;
    media.addEventListener('change', apply);
    return () => media.removeEventListener('change', apply);
  }, [state.settings.theme]);

  return null;
}

export default function App() {
  return (
    <ToastProvider>
      <AppProvider>
        <BrowserRouter>
          <ThemeSync />
          <Routes>
            <Route path="/urlaub/genehmigen" element={<ApprovalScreen />} />
            <Route element={<AppShell />}>
              <Route path="/" element={<HomeScreen />} />
              <Route path="/zeiten" element={<TimesScreen />} />
              <Route path="/projekte" element={<ProjectsScreen />} />
              <Route path="/berichte" element={<ReportsScreen />} />
              <Route path="/abwesenheiten" element={<AbsencesScreen />} />
              <Route path="/einstellungen" element={<SettingsScreen />} />
              <Route path="/mehr" element={<MoreScreen />} />
              <Route path="*" element={<NotFoundScreen />} />
            </Route>
          </Routes>
        </BrowserRouter>
      </AppProvider>
    </ToastProvider>
  );
}
