import { format } from 'date-fns';
import { de } from 'date-fns/locale';
import type { DayStats } from '../lib/time';
import { formatDuration, formatDurationWords } from '../lib/format';
import { ABSENCE_LABELS } from '../lib/catalog';

interface WeekBarsProps {
  days: DayStats[];
  todayKey: string;
}

export function scaleMaxSeconds(values: number[]): number {
  const highest = Math.max(8 * 3600, ...values);
  return Math.max(8 * 3600, Math.ceil(highest / (4 * 3600)) * 4 * 3600);
}

export function WeekBars({ days, todayKey }: WeekBarsProps) {
  const maxSeconds = scaleMaxSeconds(days.flatMap((day) => [day.workSeconds, day.targetSeconds]));

  return (
    <div className="week-chart" role="list" aria-label="Arbeitszeit pro Tag dieser Woche">
      {days.map((day) => {
        const isToday = day.dateKey === todayKey;
        const isFuture = day.dateKey > todayKey;
        const workHeight = Math.min(100, (day.workSeconds / maxSeconds) * 100);
        const targetHeight = Math.min(100, (day.targetSeconds / maxSeconds) * 100);
        const absentHeight = Math.min(100, (day.creditSeconds / maxSeconds) * 100);
        const showAbsenceBar = day.workSeconds === 0 && day.creditSeconds > 0;
        const weekday = format(day.date, 'EE', { locale: de });
        const dateNumber = format(day.date, 'd');
        const tipLines = [
          format(day.date, 'EEEE, d. MMMM', { locale: de }),
          `Arbeit: ${formatDurationWords(day.workSeconds)}`,
        ];
        if (day.targetSeconds > 0) tipLines.push(`Soll: ${formatDurationWords(day.targetSeconds)}`);
        if (day.breakSeconds > 0) tipLines.push(`Pause: ${formatDurationWords(day.breakSeconds)}`);
        if (day.absenceType) tipLines.push(`Abwesenheit: ${ABSENCE_LABELS[day.absenceType]}`);

        return (
          <div
            key={day.dateKey}
            className={`week-col ${isToday ? 'is-today' : ''} ${isFuture ? 'is-future' : ''}`}
            role="listitem"
            tabIndex={0}
            aria-label={`${format(day.date, 'EEEE, d. MMMM', { locale: de })}: ${formatDurationWords(day.workSeconds)} gearbeitet, Soll ${formatDurationWords(day.targetSeconds)}`}
          >
            <div className="week-col__plot">
              <div className="week-col__track">
                {day.targetSeconds > 0 && (
                  <span
                    className="week-col__target"
                    style={{ bottom: `${targetHeight}%` }}
                    aria-hidden="true"
                  />
                )}
                {showAbsenceBar ? (
                  <span
                    className="week-col__fill week-col__fill--absence"
                    style={{ height: `${absentHeight}%` }}
                    aria-hidden="true"
                  />
                ) : (
                  day.workSeconds > 0 && (
                    <span
                      className="week-col__fill"
                      style={{ height: `${Math.max(workHeight, 1.5)}%` }}
                      aria-hidden="true"
                    />
                  )
                )}
              </div>
              <div className="chart-tip" role="tooltip">
                {tipLines.map((line) => (
                  <span key={line}>{line}</span>
                ))}
              </div>
            </div>
            <div className="week-col__weekday">{weekday}</div>
            <div className="week-col__date">
              {isToday ? 'Heute' : dateNumber}
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function weekScaleLabel(seconds: number): string {
  return formatDuration(seconds);
}
