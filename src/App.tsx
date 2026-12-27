import { useEffect } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/AppShell';
import { RequireAuth } from './components/RequireAuth';
import { EmployerOnly, StudioOnly } from './components/RequireAccess';
import { AppProvider, useApp } from './context/AppContext';
import { AuthProvider } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import { resolveTheme } from './lib/theme';
import { AbsencesScreen } from './screens/AbsencesScreen';
import { ApprovalScreen } from './screens/ApprovalScreen';
import { CalendarScreen } from './screens/CalendarScreen';
import { EmployerScreen } from './screens/EmployerScreen';
import { FeedbackScreen } from './screens/FeedbackScreen';
import { HomeScreen } from './screens/HomeScreen';
import { LoginScreen } from './screens/LoginScreen';
import { MeinBereichScreen } from './screens/MeinBereichScreen';
import { MessagesScreen } from './screens/MessagesScreen';
import { MoreScreen } from './screens/MoreScreen';
import { NotFoundScreen } from './screens/NotFoundScreen';
import { ProjectsScreen } from './screens/ProjectsScreen';
import { RegisterScreen } from './screens/RegisterScreen';
import { ReportsScreen } from './screens/ReportsScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { TeamScreen } from './screens/TeamScreen';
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
      <AuthProvider>
        <AppProvider>
          <BrowserRouter>
            <ThemeSync />
            <Routes>
              <Route path="/login" element={<LoginScreen />} />
              <Route path="/registrieren" element={<RegisterScreen />} />
              <Route path="/urlaub/genehmigen" element={<ApprovalScreen />} />
              <Route element={<AppShell />}>
                <Route path="/" element={<HomeScreen />} />
                <Route path="/zeiten" element={<TimesScreen />} />
                <Route path="/kalender" element={<CalendarScreen />} />
                <Route
                  path="/projekte"
                  element={
                    <StudioOnly area="projekte">
                      <ProjectsScreen />
                    </StudioOnly>
                  }
                />
                <Route path="/berichte" element={<ReportsScreen />} />
                <Route path="/abwesenheiten" element={<AbsencesScreen />} />
                <Route
                  path="/einstellungen"
                  element={
                    <StudioOnly area="einstellungen">
                      <SettingsScreen />
                    </StudioOnly>
                  }
                />
                <Route path="/mehr" element={<MoreScreen />} />
                <Route
                  path="/mein-bereich"
                  element={
                    <RequireAuth>
                      <MeinBereichScreen />
                    </RequireAuth>
                  }
                />
                <Route
                  path="/nachrichten"
                  element={
                    <RequireAuth>
                      <MessagesScreen />
                    </RequireAuth>
                  }
                />
                <Route
                  path="/feedback"
                  element={
                    <RequireAuth>
                      <FeedbackScreen />
                    </RequireAuth>
                  }
                />
                <Route
                  path="/team"
                  element={
                    <RequireAuth>
                      <TeamScreen />
                    </RequireAuth>
                  }
                />
                <Route
                  path="/arbeitgeber"
                  element={
                    <RequireAuth>
                      <EmployerOnly>
                        <EmployerScreen />
                      </EmployerOnly>
                    </RequireAuth>
                  }
                />
                <Route path="*" element={<NotFoundScreen />} />
              </Route>
            </Routes>
          </BrowserRouter>
        </AppProvider>
      </AuthProvider>
    </ToastProvider>
  );
}
