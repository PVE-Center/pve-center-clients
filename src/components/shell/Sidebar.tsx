import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronsUpDown, SlidersHorizontal } from 'lucide-react';
import { isSectionActive, routeHref, type Route } from '../../lib/router';
import { StatusDot } from '../ui/Status';
import type { NavGroup } from './nav';

interface SidebarProps {
  route: Route;
  groups: NavGroup[];
  serverName: string;
  serverMeta: string;
  serverOnline: boolean;
  demoActive: boolean;
  userLabel: string;
  userMeta: string;
  needsSetup: boolean;
  onOpenServerConfig: () => void;
  settings: ReactNode;
}

export function Sidebar({
  route,
  groups,
  serverName,
  serverMeta,
  serverOnline,
  demoActive,
  userLabel,
  userMeta,
  needsSetup,
  onOpenServerConfig,
  settings,
}: SidebarProps) {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const popRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!settingsOpen) return;
    const onDown = (e: MouseEvent) => {
      if (popRef.current && !popRef.current.contains(e.target as Node)) setSettingsOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setSettingsOpen(false);
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [settingsOpen]);

  const initials = userLabel
    .split(/[\s@._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('') || 'AD';

  return (
    <nav
      aria-label="Navigation principale"
      className="sticky top-0 hidden h-screen w-[232px] shrink-0 flex-col gap-[18px] overflow-y-auto border-r border-line bg-sidebar px-3 py-[18px] md:flex"
    >
      <div className="flex items-center gap-2.5 px-2">
        <span className="flex h-7 w-7 items-center justify-center rounded-[7px] bg-[#3b76ff]" aria-hidden="true">
          <svg viewBox="0 0 64 64" className="h-[19px] w-[19px]">
            <rect x="10" y="12" width="44" height="11" rx="5.5" fill="#fff" />
            <rect x="10" y="26.5" width="44" height="11" rx="5.5" fill="#fff" />
            <rect x="10" y="41" width="27" height="11" rx="5.5" fill="#fff" />
            <circle cx="48.5" cy="46.5" r="5.5" fill="#46e08a" />
          </svg>
        </span>
        <span className="text-[15px] font-semibold tracking-tight">PVE Center</span>
      </div>

      <button
        type="button"
        onClick={onOpenServerConfig}
        className="flex w-full items-center gap-2.5 rounded-lg border border-line bg-surface px-2.5 py-2 text-left transition hover:bg-surface-2"
      >
        <StatusDot tone={serverOnline ? 'ok' : 'crit'} />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-[13px] font-medium">
            {serverName}
            {demoActive && <span className="ml-1.5 rounded bg-accent/15 px-1 py-px text-[10.5px] font-semibold text-fg">Démo</span>}
          </span>
          <span className="truncate text-xs text-muted">{serverMeta}</span>
        </span>
        <ChevronsUpDown className="h-4 w-4 shrink-0 text-muted" />
      </button>

      <div className="flex flex-col gap-3.5">
        {groups.map((group, gi) => (
          <div key={group.label ?? gi} className="flex flex-col gap-0.5">
            {group.label && <div className="px-2.5 pb-1 text-xs font-medium text-muted">{group.label}</div>}
            {group.items.map((item) => {
              const active = isSectionActive(route, item.route);
              const Icon = item.icon;
              return (
                <a
                  key={item.route}
                  href={routeHref({ name: item.route } as Route)}
                  aria-current={active ? 'page' : undefined}
                  className={`flex items-center gap-2.5 rounded-[7px] px-2.5 py-[7px] text-sm transition ${
                    active ? 'bg-surface-2 font-medium text-fg' : 'text-muted hover:bg-surface-2/60 hover:text-fg'
                  }`}
                >
                  <Icon className={`h-[17px] w-[17px] ${active ? 'text-accent' : ''}`} strokeWidth={1.8} />
                  <span className="flex-1">{item.label}</span>
                  {item.badge && (
                    <span
                      className={`rounded-full px-[7px] py-px font-mono text-[11.5px] ${
                        item.badgeTone === 'crit' ? 'bg-crit/15 text-crit-fg' : 'bg-surface-2 text-muted'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </a>
              );
            })}
          </div>
        ))}
      </div>

      <div ref={popRef} className="relative mt-auto flex flex-col gap-0.5 border-t border-line pt-3">
        {settingsOpen && (
          <div className="absolute bottom-full left-0 z-50 mb-2 w-[300px] rounded-xl border border-line bg-surface p-2 shadow-pop">
            {settings}
          </div>
        )}
        <button
          type="button"
          aria-expanded={settingsOpen}
          onClick={() => setSettingsOpen((v) => !v)}
          className="flex items-center gap-2.5 rounded-[7px] px-2.5 py-[7px] text-sm text-muted transition hover:bg-surface-2/60 hover:text-fg"
        >
          <SlidersHorizontal className="h-[17px] w-[17px]" strokeWidth={1.8} />
          <span className="flex-1 text-left">Paramètres</span>
          {needsSetup && <StatusDot tone="warn" />}
        </button>
        <div className="flex items-center gap-2.5 px-2.5 py-2">
          <span className="flex h-[26px] w-[26px] items-center justify-center rounded-full border border-line bg-surface-2 text-[11px] font-semibold">
            {initials}
          </span>
          <span className="flex min-w-0 flex-col">
            <span className="truncate text-[13px] font-medium">{userLabel}</span>
            <span className="truncate text-xs text-muted">{userMeta}</span>
          </span>
        </div>
      </div>
    </nav>
  );
}
