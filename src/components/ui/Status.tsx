import type { ReactNode } from 'react';

export type Tone = 'ok' | 'warn' | 'crit' | 'neutral' | 'accent';

const DOT: Record<Tone, string> = {
  ok: 'bg-ok',
  warn: 'bg-warn',
  crit: 'bg-crit',
  neutral: 'bg-muted',
  accent: 'bg-accent',
};

const PILL: Record<Tone, string> = {
  ok: 'bg-ok/10 text-ok-fg',
  warn: 'bg-warn/10 text-warn-fg',
  crit: 'bg-crit/10 text-crit-fg',
  neutral: 'bg-surface-2 text-muted',
  accent: 'bg-accent/10 text-fg',
};

export function StatusDot({ tone, ring = false, className = '' }: { tone: Tone; ring?: boolean; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`inline-block h-2 w-2 shrink-0 rounded-full ${DOT[tone]} ${ring ? `ring-4 ${tone === 'crit' ? 'ring-crit/15' : tone === 'warn' ? 'ring-warn/15' : 'ring-ok/15'}` : ''} ${className}`}
    />
  );
}

export function Pill({ tone = 'neutral', children, dot = false }: { tone?: Tone; children: ReactNode; dot?: boolean }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium ${PILL[tone]}`}>
      {dot && <StatusDot tone={tone} />}
      {children}
    </span>
  );
}

export function CardHeader({
  title,
  id,
  meta,
  action,
}: {
  title: string;
  id?: string;
  meta?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3 sm:px-[18px]">
      <div className="flex min-w-0 items-baseline gap-2.5">
        <h2 id={id} className="text-sm font-semibold text-fg">
          {title}
        </h2>
        {meta && <span className="truncate text-[12.5px] text-muted">{meta}</span>}
      </div>
      {action}
    </div>
  );
}

export function EmptyState({ children }: { children: ReactNode }) {
  return <p className="px-4 py-6 text-center text-[13px] text-muted sm:px-[18px]">{children}</p>;
}

export function guestStatusTone(status: string): Tone {
  if (status === 'running') return 'ok';
  if (status === 'paused' || status === 'suspended') return 'warn';
  return 'crit';
}

export function guestStatusLabel(status: string): string {
  switch (status) {
    case 'running':
      return 'Actif';
    case 'stopped':
      return 'Arrêté';
    case 'paused':
      return 'En pause';
    case 'suspended':
      return 'Suspendu';
    default:
      return status || 'Inconnu';
  }
}
