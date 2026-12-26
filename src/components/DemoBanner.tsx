import { useState } from 'react';
import { Sparkles } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useToast } from '../context/ToastContext';
import { ConfirmDialog } from './ConfirmDialog';

export function DemoBanner() {
  const { state, clearAllData } = useApp();
  const { toast } = useToast();
  const [confirmOpen, setConfirmOpen] = useState(false);

  if (!state.isDemo) return null;

  return (
    <>
      <div className="demo-banner" role="note">
        <span className="demo-banner__icon" aria-hidden="true">
          <Sparkles size={16} />
        </span>
        <p>
          <strong>Beispieldaten aktiv.</strong> Starte eine Arbeitszeit oder trage eine nach – dann geht es mit
          deinen echten Zeiten weiter.
        </p>
        <button type="button" className="demo-banner__btn" onClick={() => setConfirmOpen(true)}>
          Jetzt leer starten
        </button>
      </div>
      <ConfirmDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title="Beispieldaten entfernen?"
        message={
          <p>
            Alle Beispielprojekte, Zeiten und Abwesenheiten werden gelöscht. Deine Einstellungen bleiben erhalten
            und du startest mit einem leeren Projekt „Meine Arbeit“.
          </p>
        }
        confirmLabel="Leer starten"
        tone="primary"
        onConfirm={() => {
          clearAllData();
          toast('Beispieldaten entfernt – du kannst jetzt echt losstempeln.');
        }}
      />
    </>
  );
}
