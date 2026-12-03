import { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpCircle,
  Cpu,
  Database,
  HardDrive,
  Inbox,
  MemoryStick,
  Network,
  Server,
  TriangleAlert,
  type LucideIcon,
} from 'lucide-react';
import { Sparkline, UsageBar } from '../components/ui/Charts';
import {
  CardHeader,
  EmptyState,
  StatusDot,
  guestStatusLabel,
  guestStatusTone,
  type Tone,
} from '../components/ui/Status';
import {
  fmtBytes,
  fmtClock,
  fmtNumber,
  fmtRate,
  fmtRelative,
  fmtUptime,
  isTaskOk,
  splitValueUnit,
  taskLabel,
} from '../lib/format';
import { fetchNodeRrd } from '../lib/pveApi';
import { navigate, routeHref } from '../lib/router';
import type {
  IncidentsResponse,
  NodeRrdResponse,
  OpsOverview,
  PveOverview,
  RrdTimeframe,
  ServiceCategory,
  ServiceItem,
  UpdatesOverviewResponse,
} from '../types';

interface HomePageProps {
  overview: PveOverview | null;
  categories: ServiceCategory[];
  incidents: IncidentsResponse | null;
  ops: OpsOverview | null;
  updates: UpdatesOverviewResponse | null;
  selectedNode: string;
  lastUpdated: Date | null;
  onAcknowledge: (incidentId: string) => Promise<void>;
}

interface TodoItem {
  id: string;
  tone: Tone;
  icon: LucideIcon;
  title: string;
  desc: string;
  actionLabel: string;
  onAction: () => void;
  primary?: boolean;
}

const PERIODS: Array<{ id: RrdTimeframe; label: string }> = [
  { id: 'day', label: '24 h' },
  { id: 'week', label: '7 j' },
  { id: 'month', label: '30 j' },
];

const HEALTHY_SMART = new Set(['PASSED', 'OK', 'UNKNOWN', '']);

const TONE_ICON: Record<Tone, string> = {
  crit: 'bg-crit/15 text-crit-fg',
  warn: 'bg-warn/15 text-warn-fg',
  ok: 'bg-ok/15 text-ok-fg',
  neutral: 'bg-surface-2 text-muted',
  accent: 'bg-accent/15 text-fg',
};

function serviceEnabled(svc: ServiceItem): boolean {
  return svc.enabled !== false && svc.status !== 'disabled';
}

function median(values: number[]): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}

export function HomePage({
  overview,
  categories,
  incidents,
  ops,
  updates,
  selectedNode,
  lastUpdated,
  onAcknowledge,
}: HomePageProps) {
  const [timeframe, setTimeframe] = useState<RrdTimeframe>('day');
  const [rrd, setRrd] = useState<NodeRrdResponse | null>(null);
  const [ackBusy, setAckBusy] = useState<string | null>(null);
  const [, forceTick] = useState(0);

  const rrdNode = selectedNode || '*';
  useEffect(() => {
    let cancelled = false;
    const load = () =>
      fetchNodeRrd(rrdNode, timeframe)
        .then((data) => !cancelled && setRrd(data))
        .catch(() => !cancelled && setRrd(null));
    void load();
    const timer = window.setInterval(load, 60_000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [rrdNode, timeframe]);

  // Met à jour « il y a X s » sans attendre la prochaine actualisation.
  useEffect(() => {
    const timer = window.setInterval(() => forceTick((n) => n + 1), 10_000);
    return () => window.clearInterval(timer);
  }, []);

  const node = overview?.node;
  const resources = overview?.resources ?? [];
  const clusterNodes = overview?.cluster_nodes?.length
    ? overview.cluster_nodes
    : node
      ? [{
          name: node.name,
          status: overview?.online ? 'online' : 'offline',
          online: Boolean(overview?.online),
          cpu_pct: node.cpu_pct,
          cpus: node.cpu_threads,
          mem_used_bytes: node.mem_used_bytes,
          mem_total_bytes: node.mem_total_bytes,
          mem_pct: node.mem_pct,
          uptime_seconds: node.uptime_seconds,
          uptime_human: node.uptime_human,
        }]
      : [];

  const allServices = useMemo(
    () => categories.flatMap((c) => c.services).filter(serviceEnabled),
    [categories]
  );
  const onlineServices = allServices.filter((s) => s.online).length;
  const medianLatency = median(
    allServices.filter((s) => s.online && typeof s.latency_ms === 'number').map((s) => s.latency_ms as number)
  );

  const activeIncidents = (incidents?.incidents ?? []).filter((i) => !i.resolved_at);
  const pendingRequests = (ops?.seerr_requests ?? []).filter((r) => r.status === 1);
  const pool = overview?.external_storage?.pool;
  const drives = overview?.external_storage?.drives ?? [];

  const todos: TodoItem[] = [];
  for (const inc of activeIncidents) {
    const crit = inc.severity === 'critical';
    todos.push({
      id: `inc-${inc.id}`,
      tone: crit ? 'crit' : 'warn',
      icon: TriangleAlert,
      title: inc.title.toLowerCase().includes(inc.service_name.toLowerCase())
        ? inc.title
        : `${inc.service_name} : ${inc.title}`,
      desc: `${inc.message || 'Sonde en échec'} · depuis ${fmtRelative(inc.started_at).replace('il y a ', '')}`,
      actionLabel: inc.acknowledged ? 'Détails' : 'Acquitter',
      primary: crit && !inc.acknowledged,
      onAction: inc.acknowledged
        ? () => navigate({ name: 'alerts' })
        : async () => {
            setAckBusy(inc.id);
            try {
              await onAcknowledge(inc.id);
            } finally {
              setAckBusy(null);
            }
          },
    });
  }
  for (const n of clusterNodes.filter((cn) => !cn.online)) {
    todos.push({
      id: `node-${n.name}`,
      tone: 'crit',
      icon: Server,
      title: `Nœud ${n.name} hors ligne`,
      desc: 'Le nœud ne répond plus à l’API Proxmox',
      actionLabel: 'Voir',
      onAction: () => navigate({ name: 'guests' }),
    });
  }
  if (overview?.failover_active) {
    todos.push({
      id: 'failover',
      tone: 'warn',
      icon: Server,
      title: 'Bascule automatique active',
      desc: `Le nœud par défaut ne répond pas : données lues depuis ${overview.selected_node}`,
      actionLabel: 'Voir',
      onAction: () => navigate({ name: 'guests' }),
    });
  }
  for (const d of drives.filter((dr) => !HEALTHY_SMART.has((dr.health || '').toUpperCase()))) {
    todos.push({
      id: `smart-${d.wwn || d.mount}`,
      tone: 'warn',
      icon: HardDrive,
      title: `${d.label} : santé SMART ${d.health}`,
      desc: [d.model, d.devpath, d.mount].filter(Boolean).join(' · '),
      actionLabel: 'Voir le disque',
      onAction: () => navigate({ name: 'storage' }),
    });
  }
  if (pool && pool.total_bytes > 0 && pool.used_pct >= 85) {
    todos.push({
      id: 'pool-full',
      tone: pool.used_pct >= 95 ? 'crit' : 'warn',
      icon: Database,
      title: `${pool.name} rempli à ${fmtNumber(pool.used_pct)} %`,
      desc: `${fmtBytes(pool.avail_bytes)} libres sur ${fmtBytes(pool.total_bytes)}`,
      actionLabel: 'Voir le stockage',
      onAction: () => navigate({ name: 'storage' }),
    });
  }
  const updatesCount = updates?.summary.updates_available ?? 0;
  if (updatesCount > 0) {
    const pkgs = updates?.summary.pending_packages ?? 0;
    todos.push({
      id: 'updates',
      tone: 'neutral',
      icon: ArrowUpCircle,
      title: `${updatesCount} mise${updatesCount > 1 ? 's' : ''} à jour disponible${updatesCount > 1 ? 's' : ''}`,
      desc: pkgs > 0 ? `${pkgs} paquet${pkgs > 1 ? 's' : ''} en attente` : 'Centre de mises à jour',
      actionLabel: 'Planifier',
      onAction: () => navigate({ name: 'updates' }),
    });
  }
  if (pendingRequests.length > 0) {
    todos.push({
      id: 'seerr',
      tone: 'neutral',
      icon: Inbox,
      title: `${pendingRequests.length} demande${pendingRequests.length > 1 ? 's' : ''} Jellyseerr en attente`,
      desc: pendingRequests.slice(0, 3).map((r) => r.title).join(', '),
      actionLabel: 'Examiner',
      onAction: () => navigate({ name: 'media' }),
    });
  }

  const critCount = todos.filter((t) => t.tone === 'crit').length;
  const warnCount = todos.filter((t) => t.tone === 'warn').length;
  const heading =
    activeIncidents.length > 0
      ? `${activeIncidents.length} incident${activeIncidents.length > 1 ? 's' : ''} en cours`
      : critCount + warnCount > 0
        ? `${critCount + warnCount} point${critCount + warnCount > 1 ? 's' : ''} à surveiller`
        : 'Tout fonctionne';
  const headingTone: Tone = critCount > 0 || activeIncidents.length > 0 ? 'crit' : warnCount > 0 ? 'warn' : 'ok';
  const onlineNodes = clusterNodes.filter((n) => n.online).length;

  const points = rrd?.points ?? [];
  const lastNet = [...points].reverse().find((p) => p.netin_bps !== null);
  const storagePct = pool && pool.total_bytes > 0 ? pool.used_pct : node && node.rootfs_total_bytes > 0
    ? (node.rootfs_used_bytes / node.rootfs_total_bytes) * 100
    : 0;
  const storageSub = pool && pool.total_bytes > 0
    ? `${fmtBytes(pool.used_bytes)} sur ${fmtBytes(pool.total_bytes)} · MergerFS`
    : node
      ? `${fmtBytes(node.rootfs_used_bytes)} sur ${fmtBytes(node.rootfs_total_bytes)} · rootfs`
      : '—';

  const tiles = [
    {
      label: 'Processeur',
      icon: Cpu,
      value: node ? fmtNumber(node.cpu_pct) : '—',
      unit: '%',
      sub: node ? `${node.cpu_threads} threads · charge ${String(node.loadavg?.[0] ?? '—').replace('.', ',')}` : '—',
      spark: points.map((p) => p.cpu_pct),
    },
    {
      label: 'Mémoire',
      icon: MemoryStick,
      value: node ? fmtNumber(node.mem_pct) : '—',
      unit: '%',
      sub: node ? `${fmtBytes(node.mem_used_bytes)} sur ${fmtBytes(node.mem_total_bytes)}` : '—',
      spark: points.map((p) => p.mem_pct),
    },
    {
      label: 'Stockage',
      icon: Database,
      value: fmtNumber(storagePct),
      unit: '%',
      sub: storageSub,
      bar: storagePct,
      chip: storagePct >= 85 ? 'presque plein' : undefined,
    },
    {
      label: 'Réseau',
      icon: Network,
      ...(() => {
        const { value, unit } = splitValueUnit(fmtRate(lastNet?.netin_bps ?? null));
        return { value, unit };
      })(),
      sub: lastNet ? `↓ réception · ↑ ${fmtRate(lastNet.netout_bps)}` : 'Historique indisponible',
      spark: points.map((p) => p.netin_bps),
    },
  ];

  const topGuests = [...resources]
    .sort((a, b) => (b.status === 'running' ? 1 : 0) - (a.status === 'running' ? 1 : 0) || b.cpu_pct - a.cpu_pct)
    .slice(0, 5);

  const guestName = (vmid: string) => resources.find((r) => String(r.vmid) === vmid)?.name;
  const activity = [
    ...(incidents?.incidents ?? []).slice(0, 8).flatMap((inc) => {
      const items = [{
        key: `i-${inc.id}`,
        at: new Date(inc.started_at).getTime(),
        tone: (inc.severity === 'critical' ? 'crit' : 'warn') as Tone,
        text: `Incident ouvert : ${inc.service_name}`,
        meta: inc.title,
      }];
      if (inc.resolved_at) {
        items.push({ key: `r-${inc.id}`, at: new Date(inc.resolved_at).getTime(), tone: 'ok', text: `Rétabli : ${inc.service_name}`, meta: inc.title });
      }
      return items;
    }),
    ...(ops?.pve_tasks ?? []).slice(0, 12).map((task) => ({
      key: `t-${task.upid}`,
      at: task.starttime * 1000,
      tone: (isTaskOk(task.status) ? (task.type.includes('dump') ? 'ok' : 'neutral') : 'crit') as Tone,
      text: `${taskLabel(task.type)}${task.vmid ? ` · ${guestName(task.vmid) ?? `#${task.vmid}`}` : ''}`,
      meta: `${task.user || 'Proxmox'}${task.duration_sec ? ` · ${task.duration_sec} s` : ''}${isTaskOk(task.status) ? '' : ` · ${task.status}`}`,
    })),
  ]
    .filter((a) => Number.isFinite(a.at))
    .sort((a, b) => b.at - a.at)
    .slice(0, 6);

  return (
    <div className="mx-auto flex w-full max-w-[1240px] flex-col gap-6 px-4 pb-14 pt-6 sm:px-8 sm:pt-7">
      <section className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center gap-2.5">
            <StatusDot tone={headingTone} ring className="h-2.5 w-2.5" />
            <h2 className="text-2xl font-semibold tracking-tight">{heading}</h2>
          </div>
          <p className="text-sm text-muted">
            {allServices.length > 0 && `${onlineServices} services sur ${allServices.length} en ligne · `}
            {clusterNodes.length > 0 && `${onlineNodes} nœud${onlineNodes > 1 ? 's' : ''} opérationnel${onlineNodes > 1 ? 's' : ''} · `}
            {lastUpdated ? `dernière donnée ${fmtRelative(lastUpdated)}` : 'chargement…'}
          </p>
        </div>
        <div role="group" aria-label="Période des graphiques" className="flex gap-0.5 rounded-lg border border-line bg-surface p-[3px]">
          {PERIODS.map((p) => (
            <button
              key={p.id}
              type="button"
              aria-pressed={timeframe === p.id}
              onClick={() => setTimeframe(p.id)}
              className={`rounded-md px-3 py-1 text-[13px] transition ${
                timeframe === p.id ? 'bg-surface-2 font-medium text-fg' : 'text-muted hover:text-fg'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </section>

      <div className="flex flex-wrap items-stretch gap-5">
        <section aria-labelledby="todo-title" className="card min-w-0 flex-[3_1_460px] overflow-hidden">
          <CardHeader id="todo-title" title="À traiter" meta={todos.length ? `${todos.length} élément${todos.length > 1 ? 's' : ''}` : undefined} />
          {todos.length === 0 ? (
            <EmptyState>Rien à signaler : aucun incident, disque ou mise à jour en attente.</EmptyState>
          ) : (
            <ul>
              {todos.slice(0, 6).map((todo, idx) => {
                const Icon = todo.icon;
                return (
                  <li key={todo.id} className={`flex items-center gap-3.5 px-4 py-3.5 sm:px-[18px] ${idx ? 'border-t border-line' : ''}`}>
                    <span className={`flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-lg ${TONE_ICON[todo.tone]}`}>
                      <Icon className="h-[17px] w-[17px]" strokeWidth={1.8} />
                    </span>
                    <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="font-medium">{todo.title}</span>
                      <span className="truncate text-[13px] text-muted">{todo.desc}</span>
                    </div>
                    <button
                      type="button"
                      disabled={ackBusy === todo.id.replace('inc-', '')}
                      onClick={todo.onAction}
                      className={`${todo.primary ? 'btn-primary' : 'btn'} shrink-0`}
                    >
                      {todo.actionLabel}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section aria-labelledby="cluster-title" className="card flex min-w-0 flex-[2_1_300px] flex-col">
          <CardHeader
            id="cluster-title"
            title={clusterNodes.length > 1 ? 'Cluster' : 'Nœud'}
            action={<a href={routeHref({ name: 'guests' })} className="link-muted">Voir les invités</a>}
          />
          {clusterNodes.length === 0 ? (
            <EmptyState>Proxmox VE n’est pas encore joignable.</EmptyState>
          ) : (
            clusterNodes.map((n, idx) => (
              <div key={n.name} className={`flex flex-col gap-2.5 px-4 py-3.5 sm:px-[18px] ${idx ? 'border-t border-line' : ''}`}>
                <div className="flex items-center gap-2">
                  <StatusDot tone={n.online ? 'ok' : 'crit'} />
                  <span className="font-mono text-[13px] font-medium">{n.name}</span>
                  <span className="ml-auto text-[12.5px] text-muted">
                    {n.online ? `en ligne · ${fmtUptime(n.uptime_seconds)}` : 'hors ligne'}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  {[
                    { label: 'CPU', pct: n.cpu_pct },
                    { label: 'Mémoire', pct: n.mem_pct },
                  ].map((m) => (
                    <div key={m.label} className="flex flex-col gap-1.5">
                      <div className="flex justify-between text-[12.5px]">
                        <span className="text-muted">{m.label}</span>
                        <span className="font-mono">{fmtNumber(m.pct)} %</span>
                      </div>
                      <UsageBar pct={m.pct} tone={m.pct >= 90 ? 'crit' : m.pct >= 75 ? 'warn' : 'accent'} />
                    </div>
                  ))}
                </div>
              </div>
            ))
          )}
          {overview && (
            <div className="mt-auto border-t border-line px-4 py-3 text-[12.5px] text-muted sm:px-[18px]">
              {overview.counts.running} invités actifs sur {overview.counts.total}
              {node?.pve_version ? ` · Proxmox ${node.pve_version.replace(/^pve-manager\//, '').split('/')[0]}` : ''}
            </div>
          )}
        </section>
      </div>

      <section aria-label="Ressources" className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-[repeat(auto-fit,minmax(220px,1fr))]">
        {tiles.map((tile) => {
          const Icon = tile.icon;
          return (
            <div key={tile.label} className="card flex flex-col gap-1.5 px-4 pb-3 pt-4">
              <div className="flex items-center gap-2 text-[13px] text-muted">
                <Icon className="h-[15px] w-[15px]" strokeWidth={1.8} />
                <span>{tile.label}</span>
                {'chip' in tile && tile.chip && (
                  <span className="ml-auto rounded-full bg-warn/15 px-[7px] py-px text-[11.5px] text-warn-fg">{tile.chip}</span>
                )}
              </div>
              <div className="flex items-baseline gap-1.5">
                <span className="font-mono text-[22px] font-medium tracking-tight tabular sm:text-[28px]">{tile.value}</span>
                <span className="text-sm text-muted">{tile.unit}</span>
              </div>
              <span className="truncate text-[12.5px] text-muted">{tile.sub}</span>
              <div className="mt-1.5 flex h-11 items-end">
                {'bar' in tile && typeof tile.bar === 'number' ? (
                  <div className="w-full pb-2">
                    <UsageBar pct={tile.bar} tone={tile.bar >= 95 ? 'crit' : tile.bar >= 85 ? 'warn' : 'accent'} />
                  </div>
                ) : (
                  <Sparkline values={'spark' in tile ? tile.spark ?? [] : []} height={44} min={0} />
                )}
              </div>
            </div>
          );
        })}
      </section>

      <div className="flex flex-wrap items-stretch gap-5">
        <section aria-labelledby="guests-title" className="card min-w-0 flex-[3_1_520px] overflow-hidden">
          <CardHeader
            id="guests-title"
            title="Invités"
            meta="Top 5 par CPU"
            action={<a href={routeHref({ name: 'guests' })} className="link-muted">Voir les {resources.length}</a>}
          />
          {topGuests.length === 0 ? (
            <EmptyState>Aucun conteneur ni VM remonté par Proxmox.</EmptyState>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] border-collapse text-[13px]">
                <thead>
                  <tr className="text-left text-[12.5px] text-muted">
                    <th scope="col" className="px-4 py-2.5 font-medium sm:px-[18px]">Nom</th>
                    <th scope="col" className="px-2 py-2.5 font-medium">Nœud</th>
                    <th scope="col" className="px-2 py-2.5 font-medium">État</th>
                    <th scope="col" className="px-2 py-2.5 font-medium">CPU</th>
                    <th scope="col" className="px-2 py-2.5 font-medium">Mémoire</th>
                    <th scope="col" className="px-4 py-2.5 text-right font-medium sm:px-[18px]">Disponibilité</th>
                  </tr>
                </thead>
                <tbody>
                  {topGuests.map((g) => {
                    const tone = guestStatusTone(g.status);
                    const href = routeHref({ name: 'guest', node: g.node || '-', type: g.type, vmid: g.vmid });
                    return (
                      <tr key={`${g.node}-${g.vmid}`} className="cursor-pointer border-t border-line transition hover:bg-surface-2/50" onClick={() => (window.location.hash = href)}>
                        <td className="px-4 py-2.5 sm:px-[18px]">
                          <a href={href} className="flex items-center gap-2.5">
                            <span className="rounded-[5px] border border-line px-1.5 py-px font-mono text-[11px] text-muted">
                              {g.type === 'lxc' ? 'LXC' : 'VM'}
                            </span>
                            <span className="flex flex-col">
                              <span className="whitespace-nowrap font-medium">{g.name}</span>
                              <span className="font-mono text-xs text-muted">#{g.vmid}</span>
                            </span>
                          </a>
                        </td>
                        <td className="whitespace-nowrap px-2 py-2.5 font-mono text-[12.5px] text-muted">{g.node || '—'}</td>
                        <td className="px-2 py-2.5">
                          <span className={`inline-flex items-center gap-1.5 text-[12.5px] ${tone === 'ok' ? 'text-ok-fg' : tone === 'warn' ? 'text-warn-fg' : 'text-crit-fg'}`}>
                            <StatusDot tone={tone} />
                            {guestStatusLabel(g.status)}
                          </span>
                        </td>
                        <td className="px-2 py-2.5">
                          <div className="flex items-center gap-2.5">
                            <div className="w-16"><UsageBar pct={g.cpu_pct} /></div>
                            <span className="min-w-[44px] whitespace-nowrap font-mono text-[12.5px]">{g.status === 'running' ? `${fmtNumber(g.cpu_pct)} %` : '—'}</span>
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-2 py-2.5 font-mono text-[12.5px]">
                          {fmtBytes(g.mem_used_bytes)} / {fmtBytes(g.mem_total_bytes)}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono text-[12.5px] text-muted sm:px-[18px]">
                          {g.status === 'running' ? fmtUptime(g.uptime_seconds) : '—'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section aria-labelledby="activity-title" className="card min-w-0 flex-[2_1_300px]">
          <CardHeader
            id="activity-title"
            title="Activité récente"
            action={<a href={routeHref({ name: 'media' })} className="link-muted">Toutes les tâches</a>}
          />
          {activity.length === 0 ? (
            <EmptyState>Aucune activité récente.</EmptyState>
          ) : (
            <ol className="px-4 pb-3.5 pt-2 sm:px-[18px]">
              {activity.map((ev) => (
                <li key={ev.key} className="flex gap-3 py-2">
                  <StatusDot tone={ev.tone} className="mt-1.5" />
                  <span className="flex min-w-0 flex-1 flex-col gap-px">
                    <span className="text-[13.5px]">{ev.text}</span>
                    <span className="truncate text-xs text-muted">{ev.meta}</span>
                  </span>
                  <span className="shrink-0 font-mono text-xs text-muted">{fmtClock(ev.at)}</span>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>

      <section aria-labelledby="services-title" className="card">
        <CardHeader
          id="services-title"
          title="Services"
          meta={
            allServices.length
              ? `${onlineServices} / ${allServices.length} en ligne${medianLatency !== null ? ` · latence médiane ${medianLatency} ms` : ''}`
              : undefined
          }
          action={<a href={routeHref({ name: 'services' })} className="link-muted">Gérer les services</a>}
        />
        {categories.length === 0 ? (
          <EmptyState>Aucun service configuré. Ajoutez-en depuis la page Services.</EmptyState>
        ) : (
          <div className="flex flex-col px-4 pb-4 pt-1.5 sm:px-[18px]">
            {categories.map((cat, idx) => {
              const enabled = cat.services.filter(serviceEnabled);
              if (!enabled.length) return null;
              const up = enabled.filter((s) => s.online).length;
              return (
                <div key={cat.name} className={`flex flex-wrap items-start gap-x-4 gap-y-2.5 py-3 ${idx ? 'border-t border-line' : ''}`}>
                  <div className="flex basis-[150px] flex-col pt-2">
                    <span className="text-[13px] font-medium">{cat.name}</span>
                    <span className="text-xs text-muted">{up} / {enabled.length} en ligne</span>
                  </div>
                  <div className="grid min-w-0 flex-[1_1_420px] grid-cols-[repeat(auto-fill,minmax(176px,1fr))] gap-2">
                    {enabled.map((svc) => (
                      <a
                        key={svc.id}
                        href={routeHref({ name: 'services' })}
                        title={svc.message || svc.description}
                        className={`flex items-center gap-2.5 rounded-lg border px-[11px] py-2 transition hover:bg-surface-2 ${
                          svc.online ? 'border-line bg-canvas' : 'border-crit/60 bg-crit/10'
                        }`}
                      >
                        <StatusDot tone={svc.online ? (svc.status === 'degraded' ? 'warn' : 'ok') : 'crit'} />
                        <span className="min-w-0 flex-1 truncate text-[13px] font-medium">{svc.name}</span>
                        <span className={`font-mono text-xs ${svc.online ? 'text-muted' : 'text-crit-fg'}`}>
                          {svc.online ? (typeof svc.latency_ms === 'number' ? `${Math.round(svc.latency_ms)} ms` : 'OK') : 'hors ligne'}
                        </span>
                      </a>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
