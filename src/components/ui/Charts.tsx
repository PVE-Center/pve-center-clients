import { useMemo, useRef, useState, type MouseEvent } from 'react';

type Value = number | null | undefined;

function buildPath(values: Value[], width: number, height: number, min: number, max: number) {
  const range = max - min || 1;
  const n = values.length;
  let line = '';
  let area = '';
  let segStart: number | null = null;
  let lastX = 0;
  values.forEach((v, i) => {
    const x = n <= 1 ? 0 : (i / (n - 1)) * width;
    if (v === null || v === undefined || !Number.isFinite(v)) {
      if (segStart !== null) {
        area += ` L${lastX.toFixed(1)} ${height} L${segStart.toFixed(1)} ${height} Z`;
        segStart = null;
      }
      return;
    }
    const clamped = Math.min(max, Math.max(min, v));
    const y = height - 2 - ((clamped - min) / range) * (height - 6);
    if (segStart === null) {
      line += ` M${x.toFixed(1)} ${y.toFixed(1)}`;
      area += ` M${x.toFixed(1)} ${y.toFixed(1)}`;
      segStart = x;
    } else {
      line += ` L${x.toFixed(1)} ${y.toFixed(1)}`;
      area += ` L${x.toFixed(1)} ${y.toFixed(1)}`;
    }
    lastX = x;
  });
  if (segStart !== null) {
    area += ` L${lastX.toFixed(1)} ${height} L${(segStart as number).toFixed(1)} ${height} Z`;
  }
  return { line: line.trim(), area: area.trim() };
}

function extent(values: Value[]): [number, number] {
  const nums = values.filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  if (!nums.length) return [0, 1];
  return [Math.min(...nums), Math.max(...nums)];
}

interface SparklineProps {
  values: Value[];
  height?: number;
  min?: number;
  max?: number;
  className?: string;
  /** Couleur CSS du tracé (par défaut : accent). */
  color?: string;
  fill?: boolean;
}

export function Sparkline({ values, height = 44, min, max, className = '', color, fill = true }: SparklineProps) {
  const [lo, hi] = extent(values);
  const yMin = min ?? lo - (hi - lo) * 0.1;
  const yMax = max ?? hi + (hi - lo) * 0.1;
  const { line, area } = useMemo(() => buildPath(values, 200, height, yMin, yMax), [values, height, yMin, yMax]);
  const stroke = color ?? 'rgb(var(--tw-accent-500))';
  if (!line) {
    return <div className={className} style={{ height }} aria-hidden="true" />;
  }
  return (
    <svg
      className={`block w-full ${className}`}
      height={height}
      viewBox={`0 0 200 ${height}`}
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      {fill && <path d={area} fill={stroke} fillOpacity={0.12} stroke="none" />}
      <path d={line} fill="none" stroke={stroke} strokeWidth={1.5} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
    </svg>
  );
}

export interface ChartSeries {
  label: string;
  values: Value[];
  /** `accent` (trait plein) ou `second` (pointillé neutre). */
  tone?: 'accent' | 'second';
}

export interface ChartMarker {
  t: number;
  label: string;
}

interface LineChartProps {
  times: number[];
  series: ChartSeries[];
  height?: number;
  /** Borne haute fixe (ex. 100 pour des %). Sinon calculée sur les données. */
  max?: number;
  format: (value: number) => string;
  markers?: ChartMarker[];
}

function tickLabel(t: number, spanSec: number): string {
  const d = new Date(t * 1000);
  if (spanSec <= 2 * 86400) return d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  return d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
}

export function LineChart({ times, series, height = 120, max, format, markers = [] }: LineChartProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const allValues = series.flatMap((s) => s.values);
  const [, hi] = extent(allValues);
  const yMax = max ?? (hi > 0 ? hi * 1.15 : 1);
  const paths = useMemo(
    () => series.map((s) => buildPath(s.values, 300, height, 0, yMax)),
    [series, height, yMax]
  );

  const t0 = times[0] ?? 0;
  const t1 = times[times.length - 1] ?? 0;
  const span = Math.max(1, t1 - t0);
  const ticks = times.length > 1 ? [0, 0.25, 0.5, 0.75, 1].map((r) => t0 + r * span) : [];
  const visibleMarkers = markers.filter((m) => m.t >= t0 && m.t <= t1);

  const onMove = (e: MouseEvent<HTMLDivElement>) => {
    const box = wrapRef.current?.getBoundingClientRect();
    if (!box || times.length < 2) return;
    const ratio = Math.min(1, Math.max(0, (e.clientX - box.left) / box.width));
    setHoverIdx(Math.round(ratio * (times.length - 1)));
  };

  if (!times.length) {
    return (
      <div className="flex items-center justify-center rounded-lg border border-dashed border-line text-xs text-muted" style={{ height }}>
        Pas encore d’historique pour cette période
      </div>
    );
  }

  const hoverX = hoverIdx !== null ? (hoverIdx / (times.length - 1)) * 100 : null;

  return (
    <div className="space-y-1.5">
      <div
        ref={wrapRef}
        className="relative"
        style={{ height }}
        onMouseMove={onMove}
        onMouseLeave={() => setHoverIdx(null)}
      >
        <svg className="block h-full w-full" viewBox={`0 0 300 ${height}`} preserveAspectRatio="none" aria-hidden="true">
          <path
            d={`M0 ${height * 0.25} H300 M0 ${height * 0.5} H300 M0 ${height * 0.75} H300`}
            stroke="rgb(var(--c-border))"
            strokeWidth={1}
            vectorEffect="non-scaling-stroke"
            strokeDasharray="2 4"
          />
          {paths.map((p, i) =>
            series[i].tone === 'second' ? (
              <path
                key={series[i].label}
                d={p.line}
                fill="none"
                stroke="rgb(var(--c-muted))"
                strokeWidth={1.4}
                strokeDasharray="4 3"
                vectorEffect="non-scaling-stroke"
                strokeLinejoin="round"
              />
            ) : (
              <g key={series[i].label}>
                <path d={p.area} fill="rgb(var(--tw-accent-500))" fillOpacity={0.12} stroke="none" />
                <path
                  d={p.line}
                  fill="none"
                  stroke="rgb(var(--tw-accent-500))"
                  strokeWidth={1.6}
                  vectorEffect="non-scaling-stroke"
                  strokeLinejoin="round"
                />
              </g>
            )
          )}
        </svg>
        <span className="pointer-events-none absolute right-0 top-0 font-mono text-[11px] text-muted">
          {format(yMax)}
        </span>
        {visibleMarkers.map((m) => {
          const left = ((m.t - t0) / span) * 100;
          return (
            <div key={`${m.t}-${m.label}`} className="pointer-events-none absolute inset-y-0" style={{ left: `${left}%` }}>
              <div className="h-full border-l border-dashed border-muted/60" />
              <span className="absolute left-1.5 top-0 whitespace-nowrap text-[11px] text-muted">{m.label}</span>
            </div>
          );
        })}
        {hoverIdx !== null && hoverX !== null && (
          <>
            <div className="pointer-events-none absolute inset-y-0 border-l border-fg/30" style={{ left: `${hoverX}%` }} />
            <div
              className="pointer-events-none absolute top-5 z-10 min-w-[120px] rounded-lg border border-line bg-surface px-2.5 py-1.5 text-[11.5px] shadow-pop"
              style={hoverX > 60 ? { right: `${100 - hoverX + 1}%` } : { left: `${hoverX + 1}%` }}
            >
              <div className="mb-0.5 text-muted">{new Date(times[hoverIdx] * 1000).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</div>
              {series.map((s) => {
                const v = s.values[hoverIdx];
                return (
                  <div key={s.label} className="flex justify-between gap-3">
                    <span className="text-muted">{s.label}</span>
                    <span className="font-mono text-fg">{typeof v === 'number' ? format(v) : '—'}</span>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>
      <div className="flex justify-between font-mono text-[11px] text-muted">
        {ticks.map((t, i) => (
          <span key={i}>{i === ticks.length - 1 ? 'maint.' : tickLabel(t, span)}</span>
        ))}
      </div>
      {series.length > 1 && (
        <div className="flex gap-4 text-xs text-muted">
          {series.map((s) => (
            <span key={s.label} className="inline-flex items-center gap-1.5">
              <span
                className={s.tone === 'second' ? 'w-3.5 border-t-2 border-dashed border-muted' : 'h-0.5 w-3.5 bg-accent'}
              />
              {s.label}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

export function UsageBar({ pct, tone = 'accent' }: { pct: number; tone?: 'accent' | 'warn' | 'crit' }) {
  const color = tone === 'crit' ? 'bg-crit' : tone === 'warn' ? 'bg-warn' : 'bg-accent';
  return (
    <div className="h-1 rounded-full bg-line" aria-hidden="true">
      <div className={`h-1 rounded-full ${color}`} style={{ width: `${Math.min(100, Math.max(0, pct))}%` }} />
    </div>
  );
}
