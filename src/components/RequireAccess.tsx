import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Briefcase, Lock, MessageCircle } from 'lucide-react';
import { EmptyState } from './EmptyState';
import { useAuth } from '../context/AuthContext';
import { isRestrictedEmployee } from '../lib/permissions';

/**
 * Schützt Bereiche, die der Studioleitung vorbehalten sind (Projekte,
 * Einstellungen). Angemeldete Mitarbeiter:innen sehen einen Hinweis mit
 * weiterführenden Links; der lokale Gast-Modus bleibt unverändert nutzbar.
 */
export function StudioOnly({ area, children }: { area: 'projekte' | 'einstellungen'; children: ReactNode }) {
  const { user } = useAuth();
  if (!isRestrictedEmployee(user)) return <>{children}</>;

  const description =
    area === 'projekte'
      ? 'Projekte und Kategorien verwaltet die Studioleitung. Deine Arbeitszeit stempelst du direkt auf „Heute“ – mit den vorhandenen Kategorien oder „Ohne Projekt“ – und wertest sie unter „Berichte“ aus.'
      : 'Profil, Wochenplan, Urlaubstage und Backups verwaltet die Studioleitung. Deinen Mitarbeiter-Typ und deine Regeln findest du in „Mein Bereich“; das Design wechselst du über die Seitenleiste, unter „Mehr“ oder mobil oben rechts.';

  return (
    <div className="page page--team">
      <div className="card team-denied">
        <EmptyState
          icon={<Lock size={26} />}
          title="Nur für die Studioleitung"
          description={description}
          action={
            <div className="team-denied__actions">
              <Link to="/" className="btn btn--primary">
                Zu Heute
              </Link>
              <Link to="/mein-bereich" className="btn btn--soft">
                Mein Bereich
              </Link>
              <Link to="/nachrichten" className="btn btn--ghost">
                <MessageCircle size={16} aria-hidden="true" /> Nachrichten
              </Link>
            </div>
          }
        />
      </div>
    </div>
  );
}

/**
 * Arbeitgeberbereich: ausschließlich für die Rolle `chef` (Arbeitgeber:in /
 * Studioleitung). Mitarbeiter:innen und der lokale Gast-Modus sehen einen
 * Hinweis – die Daten gibt der Server ohnehin nur für `chef` frei.
 */
export function EmployerOnly({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  if (user?.role === 'chef') return <>{children}</>;

  return (
    <div className="page page--team">
      <div className="card team-denied">
        <EmptyState
          icon={user ? <Lock size={26} /> : <Briefcase size={26} />}
          title={user ? 'Nur für die Arbeitgeber:in' : 'Anmeldung als Arbeitgeber:in nötig'}
          description={
            user
              ? 'Urlaubsanträge entscheiden, Arbeitszeiten korrigieren und das Änderungsprotokoll einsehen kann nur die Arbeitgeber:in (Studioleitung). Deine eigenen Zeiten, Anträge und Nachrichten findest du in deinem Bereich.'
              : loading
                ? 'Deine Anmeldung wird geprüft …'
                : 'Der Arbeitgeberbereich ist nur für die Arbeitgeber:in (Studioleitung) sichtbar. Melde dich mit deinem Arbeitgeber-Konto an – Mitarbeiter:innen nutzen ihren persönlichen Bereich.'
          }
          action={
            <div className="team-denied__actions">
              {user ? (
                <>
                  <Link to="/mein-bereich" className="btn btn--primary">
                    Mein Bereich
                  </Link>
                  <Link to="/abwesenheiten" className="btn btn--soft">
                    Abwesenheiten
                  </Link>
                  <Link to="/nachrichten" className="btn btn--ghost">
                    <MessageCircle size={16} aria-hidden="true" /> Nachrichten
                  </Link>
                </>
              ) : (
                <>
                  <Link to="/login" className="btn btn--primary">
                    Zur Anmeldung
                  </Link>
                  <Link to="/" className="btn btn--soft">
                    Zur Zeiterfassung
                  </Link>
                </>
              )}
            </div>
          }
        />
      </div>
    </div>
  );
}
