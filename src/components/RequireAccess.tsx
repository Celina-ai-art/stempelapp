import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Lock, MessageCircle } from 'lucide-react';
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
