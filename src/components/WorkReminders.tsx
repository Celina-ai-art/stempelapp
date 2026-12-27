import { useEffect, useRef, useState } from 'react';
import { Coffee, Play, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useToast } from '../context/ToastContext';
import { useNow } from '../hooks/useNow';
import { getActiveEntry } from '../lib/time';
import { BREAK_REMINDER_MINUTES, isBreakReminderDue } from '../lib/time-plan';

/**
 * App-weiter Pausenhinweis: Nach 25 Minuten Pause erscheint eine gut sichtbare
 * Karte mit direktem „Wieder einstempeln“-Knopf – egal auf welcher Seite man ist.
 */
export function WorkReminders() {
  const { state, resumeWork } = useApp();
  const { toast } = useToast();
  const active = getActiveEntry(state.entries);
  const isBreak = active?.type === 'break';
  const now = useNow(isBreak ? 1000 : 5000);
  const nowMs = now.getTime();
  const due = isBreak && isBreakReminderDue(active, nowMs);

  const lastAlertedBreakIdRef = useRef<string | null>(null);
  const [bannerBreakId, setBannerBreakId] = useState<string | null>(null);

  useEffect(() => {
    if (!active || active.type !== 'break') {
      lastAlertedBreakIdRef.current = null;
      setBannerBreakId(null);
      return;
    }
    if (due && lastAlertedBreakIdRef.current !== active.id) {
      lastAlertedBreakIdRef.current = active.id;
      setBannerBreakId(active.id);
      toast(`Deine Pause dauert schon ${BREAK_REMINDER_MINUTES} Minuten – Zeit, wieder einzustempeln!`, 'info');
    }
  }, [active, due, toast]);

  if (!active || active.type !== 'break' || !due || bannerBreakId !== active.id) return null;

  const elapsedMinutes = Math.floor(Math.max(0, nowMs - Date.parse(active.start)) / 60000);

  const handleResume = () => {
    // Ohne Projekt-ID nimmt resumeWork automatisch das letzte Arbeitsprojekt.
    const result = resumeWork();
    if (!result.ok) {
      toast(result.error, 'error');
      return;
    }
    setBannerBreakId(null);
    toast('Weiter geht’s – Pause beendet und wieder eingestempelt.');
  };

  return (
    <div className="break-reminder-pop" role="alert" aria-label="Pausenhinweis">
      <span className="break-reminder-pop__icon" aria-hidden="true">
        <Coffee size={20} />
      </span>
      <div className="break-reminder-pop__body">
        <span className="break-reminder-pop__kicker">Hinweis · {BREAK_REMINDER_MINUTES} Minuten Pause</span>
        <strong>Zeit, wieder einzustempeln!</strong>
        <p>
          Deine Pause läuft seit {elapsedMinutes} Minuten. Drück auf „Wieder einstempeln“, um direkt weiterzuarbeiten.
        </p>
        <div className="break-reminder-pop__actions">
          <button type="button" className="btn btn--primary btn--sm" onClick={handleResume}>
            <Play size={14} fill="currentColor" aria-hidden="true" /> Wieder einstempeln
          </button>
          <button type="button" className="btn btn--ghost btn--sm" onClick={() => setBannerBreakId(null)}>
            Später
          </button>
        </div>
      </div>
      <button
        type="button"
        className="icon-btn icon-btn--soft break-reminder-pop__close"
        onClick={() => setBannerBreakId(null)}
        aria-label="Pausenhinweis schließen"
      >
        <X size={15} aria-hidden="true" />
      </button>
    </div>
  );
}
