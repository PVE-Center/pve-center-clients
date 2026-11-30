import { useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import {
  Archive,
  Box,
  Camera,
  CheckCircle2,
  Loader2,
  Monitor,
  Play,
  Power,
  RotateCcw,
  ShieldCheck,
  TerminalSquare,
  TriangleAlert,
  X,
} from 'lucide-react';
import { LineChart, type ChartMarker } from '../components/ui/Charts';
import { CardHeader, EmptyState, Pill, StatusDot, guestStatusLabel, guestStatusTone } from '../components/ui/Status';
import {
  fmtBytes,
  fmtClock,
  fmtDateTime,
  fmtDuration,
  fmtNumber,
  fmtPct,
  fmtRate,
  fmtRelative,
  fmtUptime,
  isTaskOk,
  taskLabel,
} from '../lib/format';
import {
  SNAPSHOT_NAME_RE,
  createGuestSnapshot,
  defaultSnapshotName,
  fetchGuestDetail,
  rollbackGuestSnapshot,
} from '../lib/pveApi';
import { openExternal } from '../lib/openExternal';
import type {
  GuestDetail,
  PveAction,
  PveOverview,
  PveResource,
  RrdTimeframe,
  ServiceCategory,
  ServiceItem,
} from '../types';

interface GuestDetailPageProps {
  node: string;
  type: 'lxc' | 'qemu';
  vmid: number;
  overview: PveOverview | null;
  categories: ServiceCategory[];
  /** Incrémenté par l'App après une action d'alimentation pour recharger la fiche. */
  refreshSignal: number;
  onRequestAction: (resource: PveResource, action: PveAction) => void;
  onToast: (toast: { type: 'success' | 'error'; message: string }) => void;
}

const PERIODS: Array<{ id: RrdTimeframe; label: string }> = [
  { id: 'hour', label: '1 h' },
  { id: 'day', label: '24 h' },
  { id: 'week', label: '7 j' },
  { id: 'month', label: '30 j' },
];

const MARKER_TYPES = /(start|stop|shutdown|reboot|reset|rollback)$/;

function hostOf(raw: string | undefined): string {
  if (!raw) return '';
  try {
    return new URL(raw.includes('://') ? raw : `http://${raw}`).hostname.toLowerCase();
  } catch {
    return raw.toLowerCase();
  }
}

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label={title}>
      <button type="button" aria-label="Fermer" className="absolute inset-0 bg-black/45" onClick={onClose} />
      <div className="safe-bottom-sheet relative w-full max-w-md rounded-t-2xl border border-line bg-surface p-5 shadow-pop sm:rounded-xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-semibold">{title}</h2>
          <button type="button" aria-label="Fermer" onClick={onClose} className="btn-ghost h-9 w-9 p-0">
            <X className="h-4 w-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function GuestDetailPage({
  node,
  type,
  vmid,
  overview,
  categories,
  refreshSignal,
  onRequestAction,
  onToast,
}: GuestDetailPageProps) {
  const [timeframe, setTimeframe] = useState<RrdTimeframe>('day');
  const [detail, setDetail] = useState<GuestDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [snapOpen, setSnapOpen] = useState(false);
  const [snapName, setSnapName] = useState('');
  const [snapDesc, setSnapDesc] = useState('');
  const [snapVmstate, setSnapVmstate] = useState(false);
  const [snapBusy, setSnapBusy] = useState(false);
  const [rollbackTarget, setRollbackTarget] = useState<string | null>(null);
  const [rollbackBusy, setRollbackBusy] = useState(false);

  const resource = overview?.resources.find(
    (r) => r.vmid === vmid && r.type === type && (node === '-' || !r.node || r.node === node)
  );
  const effectiveNode = node === '-' ? resource?.node || '' : node;

  const load = useCallback(async () => {
    try {
      const data = await fetchGuestDetail(effectiveNode, type, vmid, timeframe);
      setDetail(data);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Impossible de charger la fiche.');
    } finally {
      setLoading(false);
    }
  }, [effectiveNode, type, vmid, timeframe]);

  useEffect(() => {
    setLoading(true);
    void load();
    const timer = window.setInterval(() => void load(), 30_000);
    return () => window.clearInterval(timer);
  }, [load]);

  useEffect(() => {
    if (refreshSignal > 0) {
      const timer = window.setTimeout(() => void load(), 1500);
      return () => window.clearTimeout(timer);
    }
  }, [refreshSignal, load]);

  const hosted = useMemo<ServiceItem[]>(() => {
    if (!detail) return [];
    const ip = detail.config.primary_ip.split('/')[0].toLowerCase();
    const name = detail.name.toLowerCase();
    return categories
      .flatMap((c) => c.services)
      .filter((s) =>
        (s.guest_vmid === detail.vmid && (s.guest_type ?? 'lxc') === detail.type) ||
        [s.url, s.internal_url, s.health_url, s.ping_url, s.host].some((u) => {
          const h = hostOf(u);
          return Boolean(h) && (h === ip || h === name || h.split('.')[0] === name);
        })
      );
  }, [detail, categories]);

  const name = detail?.name ?? resource?.name ?? `${type}-${vmid}`;
  const status = detail?.status ?? resource?.status ?? 'unknown';
  const tone = guestStatusTone(status);
  const isRunning = status === 'running';
  const isSelf = detail?.is_self ?? resource?.is_self ?? false;
  const actionResource: PveResource | null = resource ?? (detail
    ? {
        vmid: detail.vmid,
        node: detail.node,
        name: detail.name,
        type: detail.type,
        status: detail.status,
        cpu_pct: detail.cpu_pct,
        cpus: detail.cpus,
        mem_used_bytes: detail.mem_used_bytes,
        mem_total_bytes: detail.mem_total_bytes,
        mem_pct: detail.mem_pct,
        disk_used_bytes: detail.disk_used_bytes,
        disk_total_bytes: detail.disk_total_bytes,
        uptime_seconds: detail.uptime_seconds,
        uptime_human: detail.uptime_human,
        tags: detail.tags,
        is_self: detail.is_self,
      }
    : null);

  const points = detail?.rrd.points ?? [];
  const times = points.map((p) => p.t);
  const markers: ChartMarker[] = (detail?.tasks ?? [])
    .filter((t) => MARKER_TYPES.test(t.type))
    .map((t) => ({ t: t.starttime, label: `${taskLabel(t.type)} ${fmtClock(t.starttime)}` }));
  const memTotal = [...points].reverse().find((p) => p.mem_total_bytes)?.mem_total_bytes ?? detail?.mem_total_bytes ?? 0;

  const charts = [
    {
      label: 'Processeur',
      meta: detail ? `${detail.cpus} cœur${detail.cpus > 1 ? 's' : ''}` : '',
      value: isRunning && detail ? fmtPct(detail.cpu_pct) : '—',
      series: [{ label: 'CPU', values: points.map((p) => p.cpu_pct) }],
      max: 100,
      format: (v: number) => `${fmtNumber(v, 0)} %`,
    },
    {
      label: 'Mémoire',
      meta: memTotal ? `sur ${fmtBytes(memTotal)}` : '',
      value: detail && isRunning ? fmtBytes(detail.mem_used_bytes) : '—',
      series: [{ label: 'Utilisée', values: points.map((p) => p.mem_used_bytes) }],
      max: memTotal || undefined,
      format: (v: number) => fmtBytes(v),
    },
    {
      label: 'Réseau',
      meta: '',
      value: fmtRate([...points].reverse().find((p) => p.netin_bps !== null)?.netin_bps ?? null),
      series: [
        { label: 'Entrant', values: points.map((p) => p.netin_bps) },
        { label: 'Sortant', values: points.map((p) => p.netout_bps), tone: 'second' as const },
      ],
      format: (v: number) => fmtRate(v),
    },
    {
      label: 'Disque',
      meta: '',
      value: fmtRate([...points].reverse().find((p) => p.diskread_bps !== null)?.diskread_bps ?? null),
      series: [
        { label: 'Lecture', values: points.map((p) => p.diskread_bps) },
        { label: 'Écriture', values: points.map((p) => p.diskwrite_bps), tone: 'second' as const },
      ],
      format: (v: number) => fmtRate(v),
    },
  ];

  const backups = detail?.backups ?? [];
  const lastBackup = backups[0];
  const backupDays = Array.from({ length: 14 }, (_, i) => {
    const day = new Date();
    day.setHours(0, 0, 0, 0);
    day.setDate(day.getDate() - (13 - i));
    const start = day.getTime() / 1000;
    const end = start + 86400;
    return backups.some((b) => b.ctime >= start && b.ctime < end);
  });
  const backupFresh = lastBackup ? Date.now() / 1000 - lastBackup.ctime < 2 * 86400 : false;

  const openSnapshot = () => {
    setSnapName(defaultSnapshotName());
    setSnapDesc('');
    setSnapVmstate(false);
    setSnapOpen(true);
  };

  const submitSnapshot = async (e: FormEvent) => {
    e.preventDefault();
    if (!SNAPSHOT_NAME_RE.test(snapName)) return;
    setSnapBusy(true);
    try {
      await createGuestSnapshot(effectiveNode, type, vmid, {
        name: snapName,
        description: snapDesc,
        vmstate: type === 'qemu' && snapVmstate,
      });
      onToast({ type: 'success', message: `Snapshot « ${snapName} » demandé pour ${name}.` });
      setSnapOpen(false);
      window.setTimeout(() => void load(), 1200);
    } catch (err) {
      onToast({ type: 'error', message: err instanceof Error ? err.message : 'Échec du snapshot.' });
    } finally {
      setSnapBusy(false);
    }
  };

  const confirmRollback = async () => {
    if (!rollbackTarget) return;
    setRollbackBusy(true);
    try {
      await rollbackGuestSnapshot(effectiveNode, type, vmid, rollbackTarget);
      onToast({ type: 'success', message: `Restauration de ${name} sur « ${rollbackTarget} » lancée.` });
      setRollbackTarget(null);
      window.setTimeout(() => void load(), 1500);
    } catch (err) {
      onToast({ type: 'error', message: err instanceof Error ? err.message : 'Échec de la restauration.' });
    } finally {
      setRollbackBusy(false);
    }
  };

  if (!detail && error) {
    return (
      <div className="mx-auto w-full max-w-[1240px] px-4 pt-10 sm:px-8">
        <div className="card flex flex-col items-center gap-3 px-6 py-10 text-center">
          <TriangleAlert className="h-8 w-8 text-crit-fg" />
          <h2 className="text-lg font-semibold">Fiche indisponible</h2>
          <p className="max-w-md text-sm text-muted">{error}</p>
          <button type="button" className="btn" onClick={() => void load()}>Réessayer</button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-[1240px] flex-col gap-5 px-4 pb-14 pt-6 sm:px-8 sm:pt-7">
      <section className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-4">
          <span className="flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-xl border border-line bg-surface">
            {type === 'lxc' ? <Box className="h-6 w-6 text-accent" strokeWidth={1.7} /> : <Monitor className="h-6 w-6 text-accent" strokeWidth={1.7} />}
          </span>
          <div className="flex min-w-0 flex-col gap-1.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="truncate text-[26px] font-semibold tracking-tight">{name}</h2>
              <Pill tone={tone} dot>
                {isRunning ? `Actif depuis ${fmtUptime(detail?.uptime_seconds ?? resource?.uptime_seconds)}` : guestStatusLabel(status)}
              </Pill>
              {loading && <Loader2 className="h-4 w-4 animate-spin text-muted" aria-label="Chargement" />}
            </div>
            <div className="flex flex-wrap items-center gap-1.5 text-[13px] text-muted">
              <span className="font-mono">{type === 'lxc' ? 'LXC' : 'VM'} {vmid}</span>
              {(detail?.node || effectiveNode) && <><span aria-hidden="true">·</span><span className="font-mono">{detail?.node || effectiveNode}</span></>}
              {detail?.config.os_label && <><span aria-hidden="true">·</span><span>{detail.config.os_label}</span></>}
              {detail?.config.primary_ip && <><span aria-hidden="true">·</span><span className="font-mono">{detail.config.primary_ip}</span></>}
              {(detail?.tags ?? resource?.tags ?? []).map((tag) => (
                <span key={tag} className="rounded-full border border-line px-2 py-px">{tag}</span>
              ))}
            </div>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {detail?.console_url ? (
            <a
              href={detail.console_url}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-primary"
              title="Ouvre la console Proxmox (connexion à l’interface Proxmox requise)"
              onClick={(e) => {
                e.preventDefault();
                openExternal(detail.console_url);
              }}
            >
              <TerminalSquare className="h-4 w-4" />
              Console
            </a>
          ) : (
            <button type="button" className="btn-primary" disabled>
              <TerminalSquare className="h-4 w-4" />
              Console
            </button>
          )}
          {actionResource && isRunning && (
            <>
              <button type="button" className="btn" onClick={() => onRequestAction(actionResource, 'reboot')}>
                <RotateCcw className="h-4 w-4" />
                Redémarrer
              </button>
              <button
                type="button"
                className="btn text-crit-fg"
                disabled={isSelf}
                title={isSelf ? 'Protégé : conteneur du panel' : undefined}
                onClick={() => onRequestAction(actionResource, 'shutdown')}
              >
                <Power className="h-4 w-4" />
                Arrêter
              </button>
            </>
          )}
          {actionResource && !isRunning && (
            <button type="button" className="btn" onClick={() => onRequestAction(actionResource, 'start')}>
              <Play className="h-4 w-4" />
              Démarrer
            </button>
          )}
          <button type="button" className="btn" onClick={openSnapshot} disabled={!detail}>
            <Camera className="h-4 w-4" />
            Snapshot
          </button>
        </div>
      </section>

      {isSelf && (
        <div className="flex items-center gap-2.5 rounded-lg border border-line bg-surface px-4 py-2.5 text-[13px] text-muted">
          <ShieldCheck className="h-4 w-4 shrink-0 text-accent" />
          Ce conteneur héberge PVE Center : l’arrêt et la restauration de snapshot sont bloqués depuis le panel.
        </div>
      )}
      {error && detail && (
        <div className="rounded-lg border border-warn/50 bg-warn/10 px-4 py-2.5 text-[13px] text-warn-fg">
          Dernière actualisation en échec : {error}
        </div>
      )}

      <div className="flex flex-wrap items-start gap-5">
        <div className="flex min-w-0 flex-[2_1_560px] flex-col gap-5">
          <section aria-labelledby="perf-title" className="card">
            <CardHeader
              id="perf-title"
              title="Performances"
              action={
                <div role="group" aria-label="Période" className="flex gap-0.5 rounded-lg border border-line bg-canvas p-[3px]">
                  {PERIODS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      aria-pressed={timeframe === p.id}
                      onClick={() => setTimeframe(p.id)}
                      className={`rounded-md px-2.5 py-1 text-[12.5px] transition ${
                        timeframe === p.id ? 'bg-surface-2 font-medium text-fg' : 'text-muted hover:text-fg'
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              }
            />
            <div className="grid grid-cols-[repeat(auto-fit,minmax(280px,1fr))] gap-px bg-line">
              {charts.map((c) => (
                <div key={c.label} className="flex flex-col gap-2 bg-surface px-4 pb-3.5 pt-4 sm:px-[18px]">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-[13px] text-muted">
                      {c.label}
                      {c.meta && <span> · {c.meta}</span>}
                    </span>
                    <span className="font-mono text-xl font-medium tracking-tight">{c.value}</span>
                  </div>
                  <LineChart times={times} series={c.series} max={c.max} format={c.format} markers={markers} />
                </div>
              ))}
            </div>
          </section>

          {hosted.length > 0 && (
            <section aria-labelledby="hosted-title" className="card">
              <CardHeader id="hosted-title" title="Services hébergés" meta="liés à cet invité ou détectés via son adresse" />
              <ul>
                {hosted.map((svc, idx) => (
                  <li key={svc.id} className={`flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 sm:px-[18px] ${idx ? 'border-t border-line' : ''}`}>
                    <StatusDot tone={svc.online ? 'ok' : 'crit'} />
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="font-medium">{svc.name}</span>
                      <span className="truncate font-mono text-xs text-muted">{svc.url || svc.internal_url}</span>
                    </span>
                    <span className={`font-mono text-[12.5px] ${svc.online ? 'text-muted' : 'text-crit-fg'}`}>
                      {svc.online ? (typeof svc.latency_ms === 'number' ? `${Math.round(svc.latency_ms)} ms` : 'en ligne') : 'hors ligne'}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section aria-labelledby="tasks-title" className="card">
            <CardHeader id="tasks-title" title="Tâches récentes" />
            {(detail?.tasks ?? []).length === 0 ? (
              <EmptyState>Aucune tâche Proxmox récente pour cet invité.</EmptyState>
            ) : (
              <ul>
                {detail!.tasks.slice(0, 8).map((task, idx) => {
                  const ok = isTaskOk(task.status);
                  const running = task.status === 'running';
                  return (
                    <li key={task.upid || idx} className={`flex items-center gap-3 px-4 py-2.5 sm:px-[18px] ${idx ? 'border-t border-line' : ''}`}>
                      <Pill tone={running ? 'accent' : ok ? 'ok' : 'crit'}>{running ? 'En cours' : ok ? 'OK' : 'Échec'}</Pill>
                      <span className="min-w-0 flex-1 truncate">{taskLabel(task.type)}</span>
                      <span className="hidden truncate text-[12.5px] text-muted sm:inline">{task.user}</span>
                      <span className="w-16 text-right font-mono text-[12.5px] text-muted">{fmtDuration(task.duration_sec)}</span>
                      <span className="w-20 text-right font-mono text-[12.5px] text-muted">{fmtClock(task.starttime)}</span>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>

        <div className="flex min-w-0 flex-[1_1_320px] flex-col gap-5">
          <section aria-labelledby="summary-title" className="card">
            <CardHeader id="summary-title" title="Résumé" />
            {detail ? (
              <dl className="px-4 pb-2.5 pt-1.5 sm:px-[18px]">
                {detail.config.summary.map((row, idx) => (
                  <div key={`${row.label}-${idx}`} className={`flex justify-between gap-4 py-2 ${idx ? 'border-t border-line' : ''}`}>
                    <dt className="text-muted">{row.label}</dt>
                    <dd className={`text-right text-[13px] ${row.mono ? 'font-mono' : ''}`}>{row.value}</dd>
                  </div>
                ))}
              </dl>
            ) : (
              <EmptyState>Chargement…</EmptyState>
            )}
            {detail?.config.description && (
              <p className="whitespace-pre-line border-t border-line px-4 py-3 text-[13px] text-muted sm:px-[18px]">
                {detail.config.description}
              </p>
            )}
          </section>

          <section aria-labelledby="snap-title" className="card">
            <CardHeader
              id="snap-title"
              title="Snapshots"
              meta={detail ? String(detail.snapshots.length) : undefined}
              action={
                <button type="button" className="btn px-2.5 py-1 text-[12.5px]" onClick={openSnapshot} disabled={!detail}>
                  Créer
                </button>
              }
            />
            {(detail?.snapshots ?? []).length === 0 ? (
              <EmptyState>Aucun snapshot. Créez-en un avant une mise à jour risquée.</EmptyState>
            ) : (
              <ul>
                {detail!.snapshots.map((snap, idx) => (
                  <li key={snap.name} className={`flex items-center gap-3 px-4 py-2.5 sm:px-[18px] ${idx ? 'border-t border-line' : ''}`}>
                    <Camera className="h-4 w-4 shrink-0 text-muted" />
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate font-mono text-[13px]">{snap.name}</span>
                      <span className="truncate text-xs text-muted">
                        {snap.snaptime ? fmtDateTime(snap.snaptime) : 'date inconnue'}
                        {snap.description ? ` · ${snap.description}` : ''}
                        {snap.vmstate ? ' · avec RAM' : ''}
                      </span>
                    </span>
                    <button
                      type="button"
                      className="btn px-2.5 py-1 text-[12.5px]"
                      disabled={isSelf}
                      title={isSelf ? 'Protégé : conteneur du panel' : undefined}
                      onClick={() => setRollbackTarget(snap.name)}
                    >
                      Restaurer
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section aria-labelledby="backup-title" className="card">
            <CardHeader
              id="backup-title"
              title="Sauvegardes"
              action={
                lastBackup ? (
                  <span className={`inline-flex items-center gap-1.5 text-[12.5px] ${backupFresh ? 'text-ok-fg' : 'text-warn-fg'}`}>
                    <StatusDot tone={backupFresh ? 'ok' : 'warn'} />
                    {backupFresh ? 'À jour' : 'Ancienne'}
                  </span>
                ) : undefined
              }
            />
            {!detail ? (
              <EmptyState>Chargement…</EmptyState>
            ) : !lastBackup ? (
              <EmptyState>
                {detail.backup_storages.length
                  ? `Aucune sauvegarde trouvée sur ${detail.backup_storages.join(', ')}.`
                  : 'Aucun stockage de sauvegarde visible sur ce nœud.'}
              </EmptyState>
            ) : (
              <div className="flex flex-col gap-3 px-4 py-3.5 sm:px-[18px]">
                <div className="flex flex-col gap-0.5">
                  <span className="font-medium">Dernière : {fmtRelative(lastBackup.ctime)}</span>
                  <span className="text-[13px] text-muted">
                    {fmtBytes(lastBackup.size_bytes)} · {lastBackup.storage}
                    {lastBackup.verified ? ' · vérifiée' : ''}
                  </span>
                </div>
                <div
                  role="img"
                  aria-label={`Sauvegardes présentes ${backupDays.filter(Boolean).length} jours sur les 14 derniers`}
                  className="flex h-[18px] gap-[3px]"
                >
                  {backupDays.map((has, i) => (
                    <span key={i} className={`flex-1 rounded-[3px] ${has ? 'bg-ok' : 'bg-line'}`} />
                  ))}
                </div>
                <ul className="flex flex-col gap-1.5">
                  {backups.slice(0, 4).map((b) => (
                    <li key={b.volid} className="flex items-center gap-2 text-[12.5px]">
                      {b.verified ? <CheckCircle2 className="h-3.5 w-3.5 text-ok-fg" /> : <Archive className="h-3.5 w-3.5 text-muted" />}
                      <span className="flex-1 text-muted">{fmtDateTime(b.ctime)}</span>
                      <span className="font-mono">{fmtBytes(b.size_bytes)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        </div>
      </div>

      {snapOpen && (
        <Modal title={`Snapshot de ${name}`} onClose={() => !snapBusy && setSnapOpen(false)}>
          <form onSubmit={submitSnapshot} className="flex flex-col gap-3.5">
            <label className="flex flex-col gap-1.5 text-[13px]">
              <span className="font-medium">Nom</span>
              <input
                value={snapName}
                onChange={(e) => setSnapName(e.target.value)}
                className="liquid-input font-mono"
                autoFocus
                aria-invalid={!SNAPSHOT_NAME_RE.test(snapName)}
              />
              {!SNAPSHOT_NAME_RE.test(snapName) && (
                <span className="text-xs text-crit-fg">2 à 40 caractères, commence par une lettre ; lettres, chiffres, « - » et « _ ».</span>
              )}
            </label>
            <label className="flex flex-col gap-1.5 text-[13px]">
              <span className="font-medium">Description <span className="font-normal text-muted">(facultatif)</span></span>
              <input value={snapDesc} onChange={(e) => setSnapDesc(e.target.value)} className="liquid-input" placeholder="Avant mise à jour…" />
            </label>
            {type === 'qemu' && (
              <label className="flex items-center gap-2.5 text-[13px]">
                <input type="checkbox" checked={snapVmstate} onChange={(e) => setSnapVmstate(e.target.checked)} className="h-4 w-4 accent-[rgb(var(--tw-accent-500))]" />
                Inclure la RAM (état de la VM)
              </label>
            )}
            <div className="mt-1 flex justify-end gap-2">
              <button type="button" className="btn" onClick={() => setSnapOpen(false)} disabled={snapBusy}>Annuler</button>
              <button type="submit" className="btn-primary" disabled={snapBusy || !SNAPSHOT_NAME_RE.test(snapName)}>
                {snapBusy && <Loader2 className="h-4 w-4 animate-spin" />}
                Créer le snapshot
              </button>
            </div>
          </form>
        </Modal>
      )}

      {rollbackTarget && (
        <Modal title="Restaurer ce snapshot ?" onClose={() => !rollbackBusy && setRollbackTarget(null)}>
          <div className="flex flex-col gap-4 text-sm">
            <p>
              <strong>{name}</strong> va revenir à l’état du snapshot <span className="font-mono">« {rollbackTarget} »</span>.
            </p>
            <p className="rounded-lg border border-crit/40 bg-crit/10 px-3 py-2.5 text-[13px] text-crit-fg">
              Toutes les modifications faites depuis ce snapshot seront perdues{isRunning ? ' et l’invité sera arrêté pendant la restauration' : ''}.
            </p>
            <div className="flex justify-end gap-2">
              <button type="button" className="btn" onClick={() => setRollbackTarget(null)} disabled={rollbackBusy}>Annuler</button>
              <button type="button" className="btn-danger" onClick={() => void confirmRollback()} disabled={rollbackBusy}>
                {rollbackBusy && <Loader2 className="h-4 w-4 animate-spin" />}
                Restaurer
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
