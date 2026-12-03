import type {
  GuestBackup,
  GuestDetail,
  GuestSnapshot,
  GuestTask,
  NodeRrdResponse,
  PveResource,
  PveTaskItem,
  RrdPoint,
  RrdTimeframe,
} from '../types';

/**
 * Mode Démo : simulation de /api/pve/rrd, /api/pve/{type}/{vmid}/detail et des snapshots.
 * Les séries sont déterministes (même graine → même courbe) pour un rendu stable.
 */

export interface DemoPveContext {
  resources: PveResource[];
  nodes: Array<{ name: string; online: boolean; cpu_pct: number; mem_used_bytes: number; mem_total_bytes: number }>;
  defaultNode: string;
  panelSelfVmid: number;
  tasks: PveTaskItem[];
  pveHost: string;
}

const TIMEFRAMES: Record<RrdTimeframe, { points: number; step: number }> = {
  hour: { points: 70, step: 60 },
  day: { points: 70, step: 1260 },
  week: { points: 84, step: 7200 },
  month: { points: 90, step: 28800 },
  year: { points: 73, step: 432000 },
};

const SNAPSHOT_RE = /^[A-Za-z][A-Za-z0-9_-]{1,39}$/;
const snapshotStore = new Map<string, GuestSnapshot[]>();

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
}

function seedOf(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967295;
}

function wave(i: number, seed: number): number {
  return (
    0.55 * Math.sin(i / 4.3 + seed * 6.28) +
    0.3 * Math.sin(i / 1.7 + seed * 12.1) +
    0.15 * Math.sin(i * 1.9 + seed * 3.3)
  );
}

function buildSeries(
  key: string,
  timeframe: RrdTimeframe,
  base: { cpu: number; memUsed: number; memTotal: number; net: number; disk: number },
  restartAtRatio: number | null
): RrdPoint[] {
  const { points, step } = TIMEFRAMES[timeframe];
  const seed = seedOf(key);
  const now = Math.floor(Date.now() / 1000 / step) * step;
  const restartIdx = restartAtRatio === null ? -1 : Math.round(restartAtRatio * (points - 1));
  const out: RrdPoint[] = [];
  for (let i = 0; i < points; i += 1) {
    const daytime = Math.max(0, Math.sin((i / points) * Math.PI)) * 0.6;
    const w = wave(i, seed);
    const afterRestart = restartIdx >= 0 && i >= restartIdx && i < restartIdx + 3;
    const cpu = afterRestart && i === restartIdx ? base.cpu * 0.1 : Math.max(0.3, base.cpu * (0.75 + 0.35 * w + daytime));
    const mem = afterRestart ? base.memUsed * (0.45 + 0.15 * (i - restartIdx)) : base.memUsed * (0.94 + 0.05 * w);
    const net = Math.max(0, base.net * (0.6 + 0.5 * w + daytime));
    const disk = Math.max(0, base.disk * (0.55 + 0.6 * wave(i + 7, seed) + daytime));
    out.push({
      t: now - (points - 1 - i) * step,
      cpu_pct: Math.round(Math.min(100, cpu) * 100) / 100,
      mem_used_bytes: Math.round(mem),
      mem_total_bytes: base.memTotal,
      mem_pct: base.memTotal ? Math.round((mem / base.memTotal) * 1000) / 10 : null,
      netin_bps: Math.round(net),
      netout_bps: Math.round(net * 0.28),
      diskread_bps: Math.round(disk),
      diskwrite_bps: Math.round(disk * 0.35),
    });
  }
  return out;
}

function nodeRrd(ctx: DemoPveContext, reqNode: string, timeframe: RrdTimeframe): NodeRrdResponse {
  const targets = reqNode === '*' || reqNode === 'all' || !reqNode
    ? ctx.nodes.filter((n) => n.online)
    : ctx.nodes.filter((n) => n.name === reqNode);
  const list = targets.length ? targets : ctx.nodes.slice(0, 1);
  const series = list.map((n) =>
    buildSeries(`node:${n.name}`, timeframe, {
      cpu: n.cpu_pct || 12,
      memUsed: n.mem_used_bytes,
      memTotal: n.mem_total_bytes,
      net: 9 * 1024 ** 2,
      disk: 14 * 1024 ** 2,
    }, null)
  );
  const points = series[0].map((pt, idx) => {
    const group = series.map((s) => s[idx]);
    const avg = (vals: Array<number | null>) => {
      const ok = vals.filter((v): v is number => v !== null);
      return ok.length ? Math.round((ok.reduce((a, b) => a + b, 0) / ok.length) * 100) / 100 : null;
    };
    const sum = (vals: Array<number | null>) => vals.reduce<number>((a, b) => a + (b ?? 0), 0);
    const used = sum(group.map((g) => g.mem_used_bytes));
    const total = sum(group.map((g) => g.mem_total_bytes));
    return {
      t: pt.t,
      cpu_pct: avg(group.map((g) => g.cpu_pct)),
      mem_used_bytes: used,
      mem_total_bytes: total,
      mem_pct: total ? Math.round((used / total) * 1000) / 10 : null,
      netin_bps: sum(group.map((g) => g.netin_bps)),
      netout_bps: sum(group.map((g) => g.netout_bps)),
      diskread_bps: sum(group.map((g) => g.diskread_bps)),
      diskwrite_bps: sum(group.map((g) => g.diskwrite_bps)),
    };
  });
  return {
    node: reqNode || ctx.defaultNode,
    nodes: list.map((n) => n.name),
    timeframe,
    points,
  };
}

function snapshotsFor(res: PveResource): GuestSnapshot[] {
  const key = `${res.type}:${res.vmid}`;
  if (!snapshotStore.has(key)) {
    const now = Math.floor(Date.now() / 1000);
    snapshotStore.set(key, [
      { name: 'avant-maj', description: 'Avant mise à jour apt', snaptime: now - 2 * 86400, vmstate: false, parent: 'initial' },
      { name: 'initial', description: 'Création', snaptime: now - 58 * 86400, vmstate: false, parent: '' },
    ]);
  }
  return snapshotStore.get(key)!;
}

function buildDetail(ctx: DemoPveContext, res: PveResource, timeframe: RrdTimeframe): GuestDetail {
  const now = Math.floor(Date.now() / 1000);
  const running = res.status === 'running';
  const memMb = Math.max(512, Math.round(res.mem_total_bytes / 1024 ** 2));
  const diskGb = Math.max(4, Math.round(res.disk_total_bytes / 1024 ** 3));
  const ip = `192.168.1.${100 + (res.vmid % 150)}/24`;
  const isMedia = res.tags.includes('media');
  const hasGpu = res.tags.includes('gpu');
  const node = res.node || ctx.defaultNode;
  const restartRatio = running ? 0.37 : null;

  const points = running
    ? buildSeries(`guest:${res.type}:${res.vmid}`, timeframe, {
        cpu: Math.max(1.5, res.cpu_pct),
        memUsed: res.mem_used_bytes || res.mem_total_bytes * 0.4,
        memTotal: res.mem_total_bytes,
        net: (isMedia ? 14 : 2) * 1024 ** 2,
        disk: (isMedia ? 30 : 4) * 1024 ** 2,
      }, restartRatio)
    : [];

  const step = TIMEFRAMES[timeframe].step * TIMEFRAMES[timeframe].points;
  const restartTime = points.length && restartRatio !== null
    ? points[Math.round(restartRatio * (points.length - 1))].t
    : now - 3600;

  const backups: GuestBackup[] = running
    ? Array.from({ length: 7 }, (_, d) => ({
        volid: `backup-nas:backup/vzdump-${res.type}-${res.vmid}-${d}.tar.zst`,
        storage: 'backup-nas',
        ctime: now - d * 86400 - 6 * 3600,
        size_bytes: Math.round((isMedia ? 24.6 : 3.2) * 1024 ** 3 * (1 - d * 0.01)),
        notes: d === 0 ? 'Sauvegarde nocturne' : '',
        protected: d === 6,
        verified: d < 5,
      }))
    : [];

  const relatedTasks: GuestTask[] = ctx.tasks
    .filter((t) => String(t.vmid) === String(res.vmid))
    .map((t) => ({
      upid: t.upid,
      type: t.type,
      status: t.status,
      user: t.user,
      starttime: t.starttime,
      endtime: t.endtime,
      duration_sec: t.duration_sec,
    }));
  const tasks: GuestTask[] = [
    ...relatedTasks,
    ...(running
      ? [
          { upid: `demo-reboot-${res.vmid}`, type: res.type === 'lxc' ? 'vzreboot' : 'qmreboot', status: 'OK', user: 'admin@pve', starttime: restartTime, endtime: restartTime + 8, duration_sec: 8 },
          ...(relatedTasks.some((t) => t.type === 'vzdump')
            ? []
            : [{ upid: `demo-dump-${res.vmid}`, type: 'vzdump', status: 'OK', user: 'root@pam', starttime: now - 6 * 3600, endtime: now - 6 * 3600 + 400, duration_sec: 400 }]),
          { upid: `demo-apt-${res.vmid}`, type: 'aptupdate', status: 'OK', user: 'root@pam', starttime: now - 30 * 3600, endtime: now - 30 * 3600 + 72, duration_sec: 72 },
        ]
      : []),
  ]
    .sort((a, b) => b.starttime - a.starttime)
    .slice(0, 12);

  const summary = [
    { label: 'Processeur', value: `${res.cpus} cœur${res.cpus > 1 ? 's' : ''}`, mono: false },
    {
      label: 'Mémoire',
      value: `${memMb % 1024 === 0 ? `${memMb / 1024} Go` : `${memMb} Mo`}${res.type === 'lxc' ? ' · swap 512 Mo' : ''}`,
      mono: false,
    },
    { label: 'Disque racine', value: `${diskGb} Go · local-lvm`, mono: false },
    ...(isMedia ? [{ label: 'Montage', value: '/mnt/pool → /media', mono: true }] : []),
    { label: 'Adresse IP', value: ip, mono: true },
    { label: 'Réseau', value: 'vmbr0 · VLAN 20', mono: false },
    { label: 'Système', value: res.type === 'lxc' ? 'Debian' : 'Linux', mono: false },
    ...(hasGpu ? [{ label: 'Périphériques', value: '1 en passthrough', mono: false }] : []),
    { label: 'Démarrage auto', value: 'Oui · ordre 3', mono: false },
    { label: 'Protection', value: res.is_self ? 'Activée' : 'Désactivée', mono: false },
  ];

  void step;
  return {
    vmid: res.vmid,
    type: res.type,
    node,
    name: res.name,
    status: res.status,
    cpu_pct: res.cpu_pct,
    cpus: res.cpus,
    mem_used_bytes: res.mem_used_bytes,
    mem_total_bytes: res.mem_total_bytes,
    mem_pct: res.mem_pct,
    disk_used_bytes: res.disk_used_bytes,
    disk_total_bytes: res.disk_total_bytes,
    netin_bytes: running ? 812 * 1024 ** 3 : 0,
    netout_bytes: running ? 96 * 1024 ** 3 : 0,
    uptime_seconds: res.uptime_seconds,
    uptime_human: res.uptime_human,
    tags: res.tags,
    is_self: res.is_self,
    config: {
      os_type: res.type === 'lxc' ? 'debian' : 'l26',
      os_label: res.type === 'lxc' ? 'Debian' : 'Linux',
      cores: res.cpus,
      memory_mb: memMb,
      swap_mb: res.type === 'lxc' ? 512 : 0,
      root_storage: 'local-lvm',
      root_size: `${diskGb}G`,
      mounts: isMedia ? ['/mnt/pool → /media'] : [],
      networks: [{ name: 'eth0', bridge: 'vmbr0', vlan: '20', ip, firewall: '1' }],
      primary_ip: ip,
      devices: hasGpu ? ['/dev/dri/renderD128'] : [],
      onboot: true,
      startup_order: '3',
      protection: res.is_self,
      description: isMedia ? 'Jellyfin, Jellyseerr et Stremio. iGPU Intel pour le transcodage.' : '',
      summary,
    },
    rrd: { timeframe, points },
    snapshots: [...snapshotsFor(res)].sort((a, b) => (b.snaptime ?? 0) - (a.snaptime ?? 0)),
    backups,
    backup_storages: ['backup-nas'],
    tasks,
    console_url: `${(ctx.pveHost || 'https://192.168.1.110:8006').replace(/\/$/, '')}/?console=${res.type === 'lxc' ? 'lxc&xtermjs=1' : 'kvm&novnc=1'}&vmid=${res.vmid}&vmname=${encodeURIComponent(res.name)}&node=${encodeURIComponent(node)}`,
  };
}

function readBody(init?: RequestInit): Record<string, unknown> {
  if (typeof init?.body !== 'string') return {};
  try {
    return JSON.parse(init.body) as Record<string, unknown>;
  } catch {
    return {};
  }
}

export function handleDemoPveExtras(
  path: string,
  method: string,
  url: URL,
  init: RequestInit | undefined,
  ctx: DemoPveContext
): Response | null {
  const tfRaw = (url.searchParams.get('timeframe') || 'day') as RrdTimeframe;
  const timeframe: RrdTimeframe = tfRaw in TIMEFRAMES ? tfRaw : 'day';
  const reqNode = (url.searchParams.get('node') || '').trim();

  if (path === '/api/pve/rrd' && method === 'GET') {
    return json(nodeRrd(ctx, reqNode, timeframe));
  }

  const findGuest = (type: string, vmid: number) =>
    ctx.resources.find((r) => r.type === type && r.vmid === vmid && (!reqNode || reqNode === '-' || !r.node || r.node === reqNode)) ??
    ctx.resources.find((r) => r.type === type && r.vmid === vmid);

  const detailMatch = path.match(/^\/api\/pve\/(lxc|qemu)\/(\d+)\/detail$/);
  if (detailMatch && method === 'GET') {
    const res = findGuest(detailMatch[1], Number(detailMatch[2]));
    if (!res) return json({ detail: `Invité ${detailMatch[1]}/${detailMatch[2]} introuvable.` }, 404);
    return json(buildDetail(ctx, res, timeframe));
  }

  const createMatch = path.match(/^\/api\/pve\/(lxc|qemu)\/(\d+)\/snapshots$/);
  if (createMatch && method === 'POST') {
    const res = findGuest(createMatch[1], Number(createMatch[2]));
    if (!res) return json({ detail: 'Invité introuvable en mode démo.' }, 404);
    const body = readBody(init);
    const name = String(body.name || '').trim();
    if (!SNAPSHOT_RE.test(name)) {
      return json({ detail: 'Nom de snapshot invalide : 2 à 40 caractères, commence par une lettre, lettres, chiffres, « - » et « _ » uniquement.' }, 400);
    }
    const list = snapshotsFor(res);
    if (list.some((s) => s.name === name)) {
      return json({ detail: `Le snapshot « ${name} » existe déjà.` }, 502);
    }
    const now = Math.floor(Date.now() / 1000);
    list.unshift({ name, description: String(body.description || ''), snaptime: now, vmstate: Boolean(body.vmstate), parent: list[0]?.name ?? '' });
    ctx.tasks.unshift({
      upid: `UPID:${res.node}:demo-snapshot-${res.vmid}-${Date.now()}`,
      type: res.type === 'lxc' ? 'vzsnapshot' : 'qmsnapshot',
      vmid: String(res.vmid),
      user: 'demo@pve',
      status: 'OK',
      starttime: now,
      endtime: now + 2,
      duration_sec: 2,
    });
    return json({ ok: true, node: res.node, vmid: res.vmid, type: res.type, snapshot: name, upid: 'demo-snapshot' });
  }

  const rollbackMatch = path.match(/^\/api\/pve\/(lxc|qemu)\/(\d+)\/snapshots\/([^/]+)\/rollback$/);
  if (rollbackMatch && method === 'POST') {
    const vmid = Number(rollbackMatch[2]);
    const name = decodeURIComponent(rollbackMatch[3]);
    if (vmid === ctx.panelSelfVmid) {
      return json({ detail: `Protection activée : impossible de restaurer le conteneur du panel (${vmid}) depuis le panel.` }, 400);
    }
    const res = findGuest(rollbackMatch[1], vmid);
    if (!res) return json({ detail: 'Invité introuvable en mode démo.' }, 404);
    if (!snapshotsFor(res).some((s) => s.name === name)) {
      return json({ detail: `Snapshot « ${name} » introuvable.` }, 502);
    }
    const now = Math.floor(Date.now() / 1000);
    ctx.tasks.unshift({
      upid: `UPID:${res.node}:demo-rollback-${vmid}-${Date.now()}`,
      type: res.type === 'lxc' ? 'vzrollback' : 'qmrollback',
      vmid: String(vmid),
      user: 'demo@pve',
      status: 'OK',
      starttime: now,
      endtime: now + 5,
      duration_sec: 5,
    });
    return json({ ok: true, node: res.node, vmid, type: res.type, snapshot: name, upid: 'demo-rollback' });
  }

  return null;
}
