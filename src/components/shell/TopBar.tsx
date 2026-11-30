import { Bell, RefreshCw, Search, Server } from 'lucide-react';
import type { ReactNode } from 'react';
import { routeHref } from '../../lib/router';
import type { RealtimeTransportMode } from '../../types';

export interface Crumb {
  label: string;
  href?: string;
}

interface TopBarProps {
  crumbs: Crumb[];
  realtimeStatus: RealtimeTransportMode;
  isRefreshing: boolean;
  activeIncidents: number;
  onRefresh: () => void;
  onOpenPalette: () => void;
  mobileTrailing?: ReactNode;
}

function realtimeLabel(status: RealtimeTransportMode): { label: string; tone: string } {
  switch (status) {
    case 'ws':
      return { label: 'Temps réel', tone: 'bg-ok' };
    case 'sse':
      return { label: 'Temps réel (SSE)', tone: 'bg-ok' };
    case 'demo':
      return { label: 'Démo', tone: 'bg-accent' };
    case 'connecting':
      return { label: 'Connexion…', tone: 'bg-warn' };
    default:
      return { label: 'Hors ligne', tone: 'bg-crit' };
  }
}

export function TopBar({
  crumbs,
  realtimeStatus,
  isRefreshing,
  activeIncidents,
  onRefresh,
  onOpenPalette,
  mobileTrailing,
}: TopBarProps) {
  const rt = realtimeLabel(realtimeStatus);
  const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);

  return (
    <header className="safe-top sticky top-0 z-30 flex flex-wrap items-center gap-x-4 gap-y-3 border-b border-line bg-canvas/95 px-4 pb-3 backdrop-blur sm:px-8 md:pt-3">
      <span className="flex h-7 w-7 items-center justify-center rounded-[7px] bg-fg text-canvas md:hidden">
        <Server className="h-4 w-4" strokeWidth={2.2} />
      </span>
      <nav aria-label="Fil d’Ariane" className="flex min-w-0 items-center gap-2 text-[15px]">
        {crumbs.map((crumb, idx) => {
          const last = idx === crumbs.length - 1;
          return (
            <span key={`${crumb.label}-${idx}`} className="flex min-w-0 items-center gap-2">
              {crumb.href && !last ? (
                <a href={crumb.href} className="truncate text-muted hover:text-fg">
                  {crumb.label}
                </a>
              ) : (
                <h1 className="truncate font-semibold">{crumb.label}</h1>
              )}
              {!last && <span className="text-muted" aria-hidden="true">/</span>}
            </span>
          );
        })}
      </nav>

      <button
        type="button"
        onClick={onOpenPalette}
        className="ml-auto hidden max-w-[520px] flex-1 basis-[280px] items-center gap-2.5 rounded-lg border border-line bg-surface px-3 py-2 text-left text-sm text-muted transition hover:border-muted/50 md:flex"
      >
        <Search className="h-4 w-4" />
        <span className="flex-1 truncate">Rechercher un invité, un service, une action…</span>
        <kbd className="rounded-[5px] border border-line bg-surface-2 px-1.5 py-px font-mono text-[11.5px]">
          {isMac ? '⌘K' : 'Ctrl K'}
        </kbd>
      </button>

      <div className="ml-auto flex items-center gap-2 md:ml-0">
        <span
          className="hidden items-center gap-[7px] rounded-full border border-line px-2.5 py-1 text-[12.5px] text-muted sm:inline-flex"
          title="État du flux temps réel"
        >
          <span className={`h-[7px] w-[7px] rounded-full ${rt.tone}`} />
          {rt.label}
        </span>
        <button
          type="button"
          onClick={onOpenPalette}
          aria-label="Rechercher"
          className="flex h-11 w-11 items-center justify-center rounded-lg border border-line bg-surface text-fg md:hidden"
        >
          <Search className="h-[18px] w-[18px]" />
        </button>
        <button
          type="button"
          onClick={onRefresh}
          aria-label="Actualiser maintenant"
          className="hidden h-[34px] w-[34px] items-center justify-center rounded-lg border border-line bg-surface text-fg transition hover:bg-surface-2 md:flex"
        >
          <RefreshCw className={`h-4 w-4 ${isRefreshing ? 'animate-spin' : ''}`} />
        </button>
        <a
          href={routeHref({ name: 'alerts' })}
          aria-label={activeIncidents > 0 ? `${activeIncidents} incident(s) en cours` : 'Alertes'}
          className="relative hidden h-[34px] w-[34px] items-center justify-center rounded-lg border border-line bg-surface text-fg transition hover:bg-surface-2 md:flex"
        >
          <Bell className="h-4 w-4" />
          {activeIncidents > 0 && (
            <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-crit px-1 text-[10px] font-semibold text-white">
              {activeIncidents}
            </span>
          )}
        </a>
        {mobileTrailing}
      </div>
    </header>
  );
}
