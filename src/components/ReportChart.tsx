import { useEffect, useMemo, useState } from 'react';
import { formatSignedDuration, formatDuration, formatDurationWords } from '../lib/format';
import type { PeriodKind, ReportBucket } from '../lib/time';
import { AbsenceBadge } from './AbsenceBadge';

interface ReportChartProps {
  buckets: ReportBucket[];
  kind: PeriodKind;
}

function scaleMaxHours(buckets: ReportBucket[]): number {
  const highest = Math.max(8 * 3600, ...buckets.flatMap((bucket) => [bucket.workSeconds, bucket.targetSeconds]));
  return Math.max(8, Math.ceil(highest / (4 * 3600)) * 4);
}

function shortHourLabel(seconds: number): string {
  const hours = seconds / 3600;
  return `${Number.isInteger(hours) ? hours : hours.toLocaleString('de-DE', { maximumFractionDigits: 1 })} h`;
}

export function ReportChart({ buckets, kind }: ReportChartProps) {
  const [selectedKey, setSelectedKey] = useState<string | null>(null);

  const defaultKey = useMemo(() => {
    if (buckets.length === 0) return null;
    const current = buckets.find(
      (bucket) => bucket.isCurrent && (bucket.workSeconds > 0 || bucket.targetSeconds > 0),
    );
    if (current) return current.key;
    const busiest = [...buckets].sort((a, b) => b.workSeconds - a.workSeconds)[0];
    return busiest?.workSeconds > 0 ? busiest.key : buckets[0].key;
  }, [buckets]);

  useEffect(() => {
    if (!selectedKey || !buckets.some((bucket) => bucket.key === selectedKey)) {
      setSelectedKey(defaultKey);
    }
  }, [buckets, defaultKey, selectedKey]);

  const selected = buckets.find((bucket) => bucket.key === selectedKey) ?? buckets[0];
  const maxHours = scaleMaxHours(buckets);
  const maxSeconds = maxHours * 3600;
  const ticks = [maxHours, (maxHours * 3) / 4, maxHours / 2, maxHours / 4, 0];
  const columnTemplate = `repeat(${buckets.length}, minmax(0, 1fr))`;
  const minWidth = kind === 'month' ? Math.max(560, buckets.length * 24 + 44) : kind === 'quarter' ? Math.max(560, buckets.length * 46 + 44) : undefined;

  const isMajorLabel = (bucket: ReportBucket, index: number) => {
    if (kind === 'month') {
      const day = Number(bucket.label);
      return day === 1 || day % 5 === 0 || index === buckets.length - 1;
    }
    return true;
  };

  if (!selected) {
    return (
      <div className="report-chart report-chart--empty">
        <p>Für diesen Zeitraum gibt es noch keine Daten.</p>
      </div>
    );
  }

  return (
    <div className={`report-chart report-chart--${kind}`}>
      <div className="rc-readout" aria-live="polite">
        <div className="rc-readout__title">
          <span className={`rc-readout__swatch ${selected.isCurrent ? 'is-current' : ''}`} aria-hidden="true" />
          <strong>{selected.fullLabel}</strong>
          {selected.absenceType && <AbsenceBadge type={selected.absenceType} small />}
        </div>
        <div className="rc-readout__metrics">
          <span>
            <small>Arbeit</small>
            <b>{formatDuration(selected.workSeconds)}</b>
          </span>
          <span>
            <small>Soll</small>
            <b>{formatDuration(selected.targetSeconds)}</b>
          </span>
          <span className={selected.saldoSeconds >= 0 ? 'is-positive' : 'is-negative'}>
            <small>Saldo</small>
            <b>{formatSignedDuration(selected.saldoSeconds)}</b>
          </span>
          {selected.breakSeconds > 0 && (
            <span className="rc-readout__extra">
              <small>Pause</small>
              <b>{formatDuration(selected.breakSeconds)}</b>
            </span>
          )}
        </div>
      </div>

      <div className="rc-scroll">
        <div className="rc" style={{ minWidth }}>
          <div className="rc__yaxis" aria-hidden="true">
            {ticks.map((hours) => (
              <span key={hours} style={{ bottom: `${(hours / maxHours) * 100}%` }}>
                {shortHourLabel(hours * 3600)}
              </span>
            ))}
          </div>
          <div className="rc__main">
            <div className="rc__plot">
              <div className="rc__grid" aria-hidden="true">
                {ticks.map((hours) => (
                  <span key={hours} style={{ bottom: `${(hours / maxHours) * 100}%` }} />
                ))}
              </div>
              <div className="rc__cols" style={{ gridTemplateColumns: columnTemplate }} role="list">
                {buckets.map((bucket) => {
                  const isSelected = selected.key === bucket.key;
                  const workHeight = Math.min(100, (bucket.workSeconds / maxSeconds) * 100);
                  const targetHeight = Math.min(100, (bucket.targetSeconds / maxSeconds) * 100);
                  const creditHeight = Math.min(100, (bucket.creditSeconds / maxSeconds) * 100);
                  const showAbsenceBar = bucket.workSeconds === 0 && bucket.creditSeconds > 0;
                  return (
                    <button
                      key={bucket.key}
                      type="button"
                      role="listitem"
                      className={`rc-col ${isSelected ? 'is-selected' : ''} ${bucket.isCurrent ? 'is-current' : ''} ${!bucket.isWorkingDay ? 'is-nonwork' : ''}`}
                      onMouseEnter={() => setSelectedKey(bucket.key)}
                      onFocus={() => setSelectedKey(bucket.key)}
                      onClick={() => setSelectedKey(bucket.key)}
                      aria-label={`${bucket.fullLabel}: ${formatDurationWords(bucket.workSeconds)} gearbeitet, Soll ${formatDurationWords(bucket.targetSeconds)}, Saldo ${formatSignedDuration(bucket.saldoSeconds)}`}
                      aria-pressed={isSelected}
                    >
                      <span className="rc-col__track">
                        {bucket.targetSeconds > 0 && (
                          <span className="rc-col__target" style={{ bottom: `${targetHeight}%` }} aria-hidden="true" />
                        )}
                        {showAbsenceBar ? (
                          <span
                            className="rc-col__fill rc-col__fill--absence"
                            style={{ height: `${creditHeight}%` }}
                            aria-hidden="true"
                          />
                        ) : (
                          bucket.workSeconds > 0 && (
                            <span
                              className="rc-col__fill"
                              style={{ height: `${Math.max(workHeight, 1.5)}%` }}
                              aria-hidden="true"
                            />
                          )
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="rc__labels" style={{ gridTemplateColumns: columnTemplate }} aria-hidden="true">
              {buckets.map((bucket, index) => (
                <div
                  key={bucket.key}
                  className={`rc-label ${bucket.isCurrent ? 'is-current' : ''} ${!isMajorLabel(bucket, index) ? 'is-minor' : ''}`}
                >
                  <span>{kind === 'week' ? bucket.subLabel : isMajorLabel(bucket, index) ? bucket.label : ''}</span>
                  {kind === 'week' && <small>{bucket.label}</small>}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="rc-legend" aria-hidden="true">
        <span>
          <i className="rc-legend__bar" /> Arbeit
        </span>
        <span>
          <i className="rc-legend__target" /> Soll
        </span>
        <span>
          <i className="rc-legend__absence" /> Abwesenheit
        </span>
      </div>
    </div>
  );
}
