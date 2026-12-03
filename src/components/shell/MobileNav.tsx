import { Bell, Box, Ellipsis, House, LayoutGrid, X } from 'lucide-react';
import { useEffect, type ReactNode } from 'react';
import { isSectionActive, routeHref, type Route } from '../../lib/router';
import type { NavGroup } from './nav';

interface MobileNavProps {
  route: Route;
  activeIncidents: number;
  moreOpen: boolean;
  onToggleMore: (open: boolean) => void;
  groups: NavGroup[];
  settings: ReactNode;
}

const PRIMARY = [
  { route: 'home' as const, label: 'Accueil', icon: House },
  { route: 'guests' as const, label: 'Invités', icon: Box },
  { route: 'services' as const, label: 'Services', icon: LayoutGrid },
  { route: 'alerts' as const, label: 'Alertes', icon: Bell },
];

export function MobileNav({ route, activeIncidents, moreOpen, onToggleMore, groups, settings }: MobileNavProps) {
  useEffect(() => {
    if (!moreOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onToggleMore(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [moreOpen, onToggleMore]);

  const secondary = groups
    .flatMap((g) => g.items)
    .filter((item) => !PRIMARY.some((p) => p.route === item.route));
  const moreActive = secondary.some((item) => isSectionActive(route, item.route));

  return (
    <>
      {moreOpen && (
        <div className="fixed inset-0 z-40 md:hidden" role="dialog" aria-modal="true" aria-label="Plus">
          <button type="button" aria-label="Fermer" className="absolute inset-0 bg-black/40" onClick={() => onToggleMore(false)} />
          <div className="safe-bottom-sheet absolute inset-x-0 bottom-0 max-h-[85vh] overflow-y-auto rounded-t-2xl border-t border-line bg-surface px-3 pt-3">
            <div className="mb-2 flex items-center justify-between px-2">
              <span className="text-sm font-semibold">Plus</span>
              <button type="button" aria-label="Fermer" onClick={() => onToggleMore(false)} className="btn-ghost h-10 w-10">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mb-3 grid grid-cols-2 gap-2">
              {secondary.map((item) => {
                const Icon = item.icon;
                return (
                  <a
                    key={item.route}
                    href={routeHref({ name: item.route } as Route)}
                    onClick={() => onToggleMore(false)}
                    className="flex min-h-[52px] items-center gap-2.5 rounded-xl border border-line bg-canvas px-3 text-sm font-medium"
                  >
                    <Icon className="h-[18px] w-[18px] text-muted" />
                    <span className="flex-1">{item.label}</span>
                    {item.badge && <span className="font-mono text-xs text-muted">{item.badge}</span>}
                  </a>
                );
              })}
            </div>
            <div className="border-t border-line pt-2">{settings}</div>
          </div>
        </div>
      )}

      <nav
        aria-label="Navigation principale"
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-line bg-sidebar/95 px-2 pt-1.5 backdrop-blur md:hidden"
        style={{ paddingBottom: 'max(0.5rem, env(safe-area-inset-bottom, 0px))' }}
      >
        {PRIMARY.map(({ route: target, label, icon: Icon }) => {
          const active = isSectionActive(route, target);
          return (
            <a
              key={target}
              href={routeHref({ name: target } as Route)}
              aria-current={active ? 'page' : undefined}
              className={`relative flex min-h-[48px] flex-col items-center justify-center gap-0.5 text-[11px] ${
                active ? 'font-semibold text-fg' : 'text-muted'
              }`}
            >
              <Icon className={`h-[22px] w-[22px] ${active ? 'text-accent' : ''}`} strokeWidth={1.8} />
              {label}
              {target === 'alerts' && activeIncidents > 0 && (
                <span className="absolute left-1/2 top-0.5 ml-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-crit px-1 text-[10px] font-semibold text-white">
                  {activeIncidents}
                </span>
              )}
            </a>
          );
        })}
        <button
          type="button"
          onClick={() => onToggleMore(!moreOpen)}
          aria-expanded={moreOpen}
          className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 text-[11px] ${
            moreActive || moreOpen ? 'font-semibold text-fg' : 'text-muted'
          }`}
        >
          <Ellipsis className={`h-[22px] w-[22px] ${moreActive ? 'text-accent' : ''}`} strokeWidth={1.8} />
          Plus
        </button>
      </nav>
    </>
  );
}
