import { useMemo, useState } from 'react';
import { Play, Power, RotateCcw, Search } from 'lucide-react';
import { UsageBar } from '../components/ui/Charts';
import { CardHeader, EmptyState, StatusDot, guestStatusLabel, guestStatusTone } from '../components/ui/Status';
import { fmtBytes, fmtNumber, fmtUptime } from '../lib/format';
import { routeHref } from '../lib/router';
import type { PveAction, PveOverview, PveResource } from '../types';

interface GuestsPageProps {
  overview: PveOverview | null;
  selectedNode: string;
  onSelectNode: (node: string) => void;
  onRequestAction: (resource: PveResource, action: PveAction) => void;
}

type StatusFilter = 'all' | 'running' | 'stopped';

export function GuestsPage({ overview, selectedNode, onSelectNode, onRequestAction }: GuestsPageProps) {
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const resources = overview?.resources ?? [];
  const clusterNodes = overview?.cluster_nodes ?? [];

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return resources.filter((r) => {
      if (statusFilter === 'running' && r.status !== 'running') return false;
      if (statusFilter === 'stopped' && r.status === 'running') return false;
      if (!q) return true;
      return (
        r.name.toLowerCase().includes(q) ||
        String(r.vmid).includes(q) ||
        r.tags.some((t) => t.toLowerCase().includes(q)) ||
        (r.node ?? '').toLowerCase().includes(q)
      );
    });
  }, [resources, query, statusFilter]);

  const running = resources.filter((r) => r.status === 'running').length;

  const nodeOptions = [
    { id: '', label: 'Nœud par défaut' },
    ...(clusterNodes.length > 1 ? [{ id: '*', label: 'Tous les nœuds' }] : []),
    ...clusterNodes.map((n) => ({ id: n.name, label: n.name, online: n.online })),
  ];

  return (
    <div className="mx-auto flex w-full max-w-[1240px] flex-col gap-5 px-4 pb-14 pt-6 sm:px-8 sm:pt-7">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight">Invités</h2>
          <p className="text-sm text-muted">
            {resources.length} conteneurs et VM · {running} actifs
            {overview?.failover_active ? ` · bascule active sur ${overview.selected_node}` : ''}
          </p>
        </div>
        {nodeOptions.length > 2 && (
          <div role="group" aria-label="Nœud" className="flex flex-wrap gap-0.5 rounded-lg border border-line bg-surface p-[3px]">
            {nodeOptions.map((opt) => (
              <button
                key={opt.id || 'default'}
                type="button"
                aria-pressed={selectedNode === opt.id}
                onClick={() => onSelectNode(opt.id)}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-[13px] transition ${
                  selectedNode === opt.id ? 'bg-surface-2 font-medium text-fg' : 'text-muted hover:text-fg'
                }`}
              >
                {'online' in opt && <StatusDot tone={opt.online ? 'ok' : 'crit'} />}
                {opt.label}
              </button>
            ))}
          </div>
        )}
      </div>

      <section className="card overflow-hidden" aria-labelledby="guest-list-title">
        <CardHeader
          id="guest-list-title"
          title="Tous les invités"
          meta={`${filtered.length} affiché${filtered.length > 1 ? 's' : ''}`}
          action={
            <div className="flex flex-wrap items-center gap-2">
              <label className="relative">
                <span className="sr-only">Filtrer les invités</span>
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Nom, ID, tag…"
                  className="liquid-input h-8 w-48 py-1 pl-8 text-[13px]"
                />
              </label>
              <div role="group" aria-label="État" className="flex gap-0.5 rounded-lg border border-line bg-canvas p-0.5">
                {([
                  ['all', 'Tous'],
                  ['running', 'Actifs'],
                  ['stopped', 'Arrêtés'],
                ] as const).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={statusFilter === id}
                    onClick={() => setStatusFilter(id)}
                    className={`rounded-md px-2.5 py-1 text-xs transition ${
                      statusFilter === id ? 'bg-surface-2 font-medium text-fg' : 'text-muted hover:text-fg'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          }
        />
        {filtered.length === 0 ? (
          <EmptyState>{resources.length ? 'Aucun invité ne correspond au filtre.' : 'Aucun conteneur ni VM remonté par Proxmox.'}</EmptyState>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] border-collapse text-[13px]">
              <thead>
                <tr className="text-left text-[12.5px] text-muted">
                  <th scope="col" className="px-4 py-2.5 font-medium sm:px-[18px]">Nom</th>
                  <th scope="col" className="px-2 py-2.5 font-medium">Nœud</th>
                  <th scope="col" className="px-2 py-2.5 font-medium">État</th>
                  <th scope="col" className="px-2 py-2.5 font-medium">CPU</th>
                  <th scope="col" className="px-2 py-2.5 font-medium">Mémoire</th>
                  <th scope="col" className="px-2 py-2.5 font-medium">Disponibilité</th>
                  <th scope="col" className="px-4 py-2.5 text-right font-medium sm:px-[18px]">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((g) => {
                  const tone = guestStatusTone(g.status);
                  const isRunning = g.status === 'running';
                  const href = routeHref({ name: 'guest', node: g.node || '-', type: g.type, vmid: g.vmid });
                  return (
                    <tr key={`${g.node}-${g.vmid}`} className="border-t border-line transition hover:bg-surface-2/50">
                      <td className="px-4 py-2.5 sm:px-[18px]">
                        <a href={href} className="flex items-center gap-2.5 hover:underline">
                          <span className="rounded-[5px] border border-line px-1.5 py-px font-mono text-[11px] text-muted no-underline">
                            {g.type === 'lxc' ? 'LXC' : 'VM'}
                          </span>
                          <span className="flex flex-col">
                            <span className="whitespace-nowrap font-medium">{g.name}</span>
                            <span className="font-mono text-xs text-muted">
                              #{g.vmid}
                              {g.tags.length > 0 && ` · ${g.tags.join(', ')}`}
                            </span>
                          </span>
                        </a>
                      </td>
                      <td className="px-2 py-2.5 font-mono text-[12.5px] text-muted">{g.node || '—'}</td>
                      <td className="px-2 py-2.5">
                        <span className={`inline-flex items-center gap-1.5 text-[12.5px] ${tone === 'ok' ? 'text-ok-fg' : tone === 'warn' ? 'text-warn-fg' : 'text-crit-fg'}`}>
                          <StatusDot tone={tone} />
                          {guestStatusLabel(g.status)}
                        </span>
                      </td>
                      <td className="px-2 py-2.5">
                        <div className="flex items-center gap-2.5">
                          <div className="w-16"><UsageBar pct={g.cpu_pct} /></div>
                          <span className="min-w-[44px] whitespace-nowrap font-mono text-[12.5px]">{isRunning ? `${fmtNumber(g.cpu_pct)} %` : '—'}</span>
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-2 py-2.5 font-mono text-[12.5px]">
                        {fmtBytes(g.mem_used_bytes)} / {fmtBytes(g.mem_total_bytes)}
                      </td>
                      <td className="px-2 py-2.5 font-mono text-[12.5px] text-muted">{isRunning ? fmtUptime(g.uptime_seconds) : '—'}</td>
                      <td className="px-4 py-2 sm:px-[18px]">
                        <div className="flex justify-end gap-1">
                          {isRunning ? (
                            <>
                              <button
                                type="button"
                                title="Redémarrer"
                                aria-label={`Redémarrer ${g.name}`}
                                onClick={() => onRequestAction(g, 'reboot')}
                                className="btn-ghost h-8 w-8 p-0"
                              >
                                <RotateCcw className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                title={g.is_self ? 'Protégé : conteneur du panel' : 'Arrêter'}
                                aria-label={`Arrêter ${g.name}`}
                                disabled={g.is_self}
                                onClick={() => onRequestAction(g, 'shutdown')}
                                className="btn-ghost h-8 w-8 p-0 hover:text-crit-fg disabled:opacity-40"
                              >
                                <Power className="h-4 w-4" />
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              title="Démarrer"
                              aria-label={`Démarrer ${g.name}`}
                              onClick={() => onRequestAction(g, 'start')}
                              className="btn-ghost h-8 w-8 p-0 hover:text-ok-fg"
                            >
                              <Play className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
