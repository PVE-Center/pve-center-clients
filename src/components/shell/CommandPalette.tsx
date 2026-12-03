import { useEffect, useMemo, useRef, useState } from 'react';
import { Box, CornerDownLeft, LayoutGrid, Search, Zap, type LucideIcon } from 'lucide-react';
import type { NavGroup } from './nav';
import { navigate, type Route } from '../../lib/router';
import type { PveResource, ServiceItem } from '../../types';

export interface PaletteAction {
  id: string;
  label: string;
  hint?: string;
  run: () => void;
}

interface PaletteItem {
  id: string;
  label: string;
  hint: string;
  section: string;
  icon: LucideIcon;
  run: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  groups: NavGroup[];
  guests: PveResource[];
  services: ServiceItem[];
  actions: PaletteAction[];
}

function normalize(text: string): string {
  return text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

export function CommandPalette({ open, onClose, groups, guests, services, actions }: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [cursor, setCursor] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setCursor(0);
      window.setTimeout(() => inputRef.current?.focus(), 10);
    }
  }, [open]);

  const items = useMemo<PaletteItem[]>(() => {
    const pages: PaletteItem[] = groups.flatMap((g) =>
      g.items.map((item) => ({
        id: `page-${item.route}`,
        label: item.label,
        hint: g.label ?? 'Navigation',
        section: 'Pages',
        icon: item.icon,
        run: () => navigate({ name: item.route } as Route),
      }))
    );
    const guestItems: PaletteItem[] = guests.map((g) => ({
      id: `guest-${g.node}-${g.vmid}`,
      label: g.name,
      hint: `${g.type === 'lxc' ? 'LXC' : 'VM'} ${g.vmid}${g.node ? ` · ${g.node}` : ''}`,
      section: 'Invités',
      icon: Box,
      run: () => navigate({ name: 'guest', node: g.node || '-', type: g.type, vmid: g.vmid }),
    }));
    const serviceItems: PaletteItem[] = services.map((s) => ({
      id: `svc-${s.id}`,
      label: s.name,
      hint: s.online ? 'En ligne' : 'Hors ligne',
      section: 'Services',
      icon: LayoutGrid,
      run: () => navigate({ name: 'services' }),
    }));
    const actionItems: PaletteItem[] = actions.map((a) => ({
      id: `act-${a.id}`,
      label: a.label,
      hint: a.hint ?? 'Action',
      section: 'Actions',
      icon: Zap,
      run: a.run,
    }));
    return [...pages, ...actionItems, ...guestItems, ...serviceItems];
  }, [groups, guests, services, actions]);

  const filtered = useMemo(() => {
    const q = normalize(query.trim());
    if (!q) return items.filter((i) => i.section !== 'Services').slice(0, 30);
    return items
      .filter((i) => normalize(`${i.label} ${i.hint} ${i.section}`).includes(q))
      .slice(0, 40);
  }, [items, query]);

  useEffect(() => setCursor(0), [query]);

  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-index="${cursor}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [cursor]);

  if (!open) return null;

  const choose = (item: PaletteItem | undefined) => {
    if (!item) return;
    onClose();
    item.run();
  };

  let lastSection = '';

  return (
    <div className="fixed inset-0 z-[60] flex items-start justify-center px-4 pt-[12vh]" role="dialog" aria-modal="true" aria-label="Recherche et actions">
      <button type="button" aria-label="Fermer" className="absolute inset-0 bg-black/45" onClick={onClose} />
      <div className="relative w-full max-w-xl overflow-hidden rounded-xl border border-line bg-surface shadow-pop">
        <div className="flex items-center gap-3 border-b border-line px-4">
          <Search className="h-4 w-4 text-muted" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setCursor((c) => Math.min(filtered.length - 1, c + 1));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setCursor((c) => Math.max(0, c - 1));
              } else if (e.key === 'Enter') {
                e.preventDefault();
                choose(filtered[cursor]);
              } else if (e.key === 'Escape') {
                onClose();
              }
            }}
            placeholder="Rechercher un invité, un service, une page…"
            aria-label="Rechercher"
            className="h-12 flex-1 bg-transparent text-[15px] text-fg placeholder-muted outline-none"
          />
          <kbd className="rounded border border-line px-1.5 font-mono text-[11px] text-muted">Échap</kbd>
        </div>
        <ul ref={listRef} className="max-h-[50vh] overflow-y-auto py-1.5" role="listbox">
          {filtered.length === 0 && <li className="px-4 py-6 text-center text-sm text-muted">Aucun résultat</li>}
          {filtered.map((item, idx) => {
            const header = item.section !== lastSection ? item.section : null;
            lastSection = item.section;
            const Icon = item.icon;
            const active = idx === cursor;
            return (
              <li key={item.id}>
                {header && <div className="px-4 pb-1 pt-2 text-xs font-medium text-muted">{header}</div>}
                <button
                  type="button"
                  role="option"
                  aria-selected={active}
                  data-index={idx}
                  onMouseMove={() => setCursor(idx)}
                  onClick={() => choose(item)}
                  className={`flex w-full items-center gap-3 px-4 py-2 text-left text-sm ${active ? 'bg-surface-2' : ''}`}
                >
                  <Icon className="h-4 w-4 shrink-0 text-muted" />
                  <span className="flex-1 truncate">{item.label}</span>
                  <span className="truncate text-xs text-muted">{item.hint}</span>
                  {active && <CornerDownLeft className="h-3.5 w-3.5 text-muted" />}
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
