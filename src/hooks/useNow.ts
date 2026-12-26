import { useEffect, useState } from 'react';

/**
 * Liefert die aktuelle Zeit und aktualisiert sie in einem festen Intervall.
 * Bei sekündlicher Anzeige wird auf die nächste volle Sekunde ausgerichtet,
 * damit die Stempeluhr nach dem Einstempeln sofort sichtbar weiterläuft.
 */
export function useNow(intervalMs: number = 1000): Date {
  const [now, setNow] = useState<Date>(() => new Date());

  useEffect(() => {
    let timer = 0;
    let cancelled = false;

    const schedule = () => {
      const baseDelay = intervalMs === 1000 ? 1000 - (Date.now() % 1000) + 8 : intervalMs;
      timer = window.setTimeout(() => {
        if (cancelled) return;
        setNow(new Date());
        schedule();
      }, Math.max(16, baseDelay));
    };

    const tick = () => setNow(new Date());
    const onVisibility = () => {
      if (document.visibilityState === 'visible') tick();
    };

    schedule();
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [intervalMs]);

  return now;
}
