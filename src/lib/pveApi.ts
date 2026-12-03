import type { GuestDetail, NodeRrdResponse, RrdTimeframe } from '../types';

/** Appels de la fiche invité et de l'historique RRD (passent par l'intercepteur fetch : serveur distant, jeton, Démo). */

async function readJson<T>(resp: Response): Promise<T> {
  const data = (await resp.json().catch(() => ({}))) as T & { detail?: unknown };
  if (!resp.ok) {
    const detail = typeof data.detail === 'string' ? data.detail : `Erreur HTTP ${resp.status}`;
    throw new Error(detail);
  }
  return data;
}

function nodeQuery(node: string | undefined, extra: Record<string, string> = {}): string {
  const params = new URLSearchParams(extra);
  if (node && node !== '-') params.set('node', node);
  const qs = params.toString();
  return qs ? `?${qs}` : '';
}

export async function fetchNodeRrd(node: string, timeframe: RrdTimeframe = 'day'): Promise<NodeRrdResponse> {
  const resp = await fetch(`/api/pve/rrd${nodeQuery(node || '*', { timeframe })}`);
  return readJson<NodeRrdResponse>(resp);
}

export async function fetchGuestDetail(
  node: string,
  type: 'lxc' | 'qemu',
  vmid: number,
  timeframe: RrdTimeframe = 'day'
): Promise<GuestDetail> {
  const resp = await fetch(`/api/pve/${type}/${vmid}/detail${nodeQuery(node, { timeframe })}`);
  return readJson<GuestDetail>(resp);
}

export async function createGuestSnapshot(
  node: string,
  type: 'lxc' | 'qemu',
  vmid: number,
  body: { name: string; description?: string; vmstate?: boolean }
): Promise<{ ok: boolean; snapshot: string }> {
  const resp = await fetch(`/api/pve/${type}/${vmid}/snapshots${nodeQuery(node)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return readJson(resp);
}

export async function rollbackGuestSnapshot(
  node: string,
  type: 'lxc' | 'qemu',
  vmid: number,
  name: string
): Promise<{ ok: boolean; snapshot: string }> {
  const resp = await fetch(
    `/api/pve/${type}/${vmid}/snapshots/${encodeURIComponent(name)}/rollback${nodeQuery(node)}`,
    { method: 'POST' }
  );
  return readJson(resp);
}

export async function acknowledgeIncident(incidentId: string): Promise<void> {
  const resp = await fetch(`/api/incidents/${encodeURIComponent(incidentId)}/ack`, { method: 'POST' });
  await readJson(resp);
}

export const SNAPSHOT_NAME_RE = /^[A-Za-z][A-Za-z0-9_-]{1,39}$/;

export function defaultSnapshotName(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `snap-${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}`;
}
