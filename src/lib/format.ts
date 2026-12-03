/** Formatage français partagé par la nouvelle interface (nombres, octets, débits, dates). */

const nf1 = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1, minimumFractionDigits: 1 });
const nf0 = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 });

export function fmtNumber(value: number, digits = 1): string {
  if (!Number.isFinite(value)) return '—';
  return digits === 0 ? nf0.format(value) : nf1.format(value);
}

export function fmtPct(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  return `${fmtNumber(value)} %`;
}

export function fmtBytes(bytes: number | null | undefined, digits = 1): string {
  if (!bytes || bytes <= 0) return '0 o';
  const units = ['o', 'Ko', 'Mo', 'Go', 'To', 'Po'];
  let value = bytes;
  let idx = 0;
  while (value >= 1024 && idx < units.length - 1) {
    value /= 1024;
    idx += 1;
  }
  const shown = value >= 100 || idx === 0 ? fmtNumber(value, 0) : fmtNumber(value, digits);
  return `${shown} ${units[idx]}`;
}

export function fmtRate(bytesPerSec: number | null | undefined): string {
  if (bytesPerSec === null || bytesPerSec === undefined || !Number.isFinite(bytesPerSec)) return '—';
  if (bytesPerSec >= 1024 ** 2) return `${fmtNumber(bytesPerSec / 1024 ** 2)} Mo/s`;
  if (bytesPerSec >= 1024) return `${fmtNumber(bytesPerSec / 1024, 0)} Ko/s`;
  return `${fmtNumber(bytesPerSec, 0)} o/s`;
}

export function splitValueUnit(text: string): { value: string; unit: string } {
  const idx = text.lastIndexOf(' ');
  if (idx <= 0) return { value: text, unit: '' };
  return { value: text.slice(0, idx), unit: text.slice(idx + 1) };
}

function toDate(input: string | number | Date | null | undefined): Date | null {
  if (input === null || input === undefined || input === '') return null;
  if (input instanceof Date) return input;
  const date = typeof input === 'number' ? new Date(input < 1e12 ? input * 1000 : input) : new Date(input);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function fmtRelative(input: string | number | Date | null | undefined, now = Date.now()): string {
  const date = toDate(input);
  if (!date) return '—';
  const diffSec = Math.round((now - date.getTime()) / 1000);
  if (diffSec < 0) return 'à l’instant';
  if (diffSec < 45) return `il y a ${Math.max(1, diffSec)} s`;
  const min = Math.round(diffSec / 60);
  if (min < 60) return `il y a ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `il y a ${h} h`;
  const d = Math.round(h / 24);
  if (d < 30) return `il y a ${d} j`;
  return date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function fmtClock(input: string | number | Date | null | undefined, now = new Date()): string {
  const date = toDate(input);
  if (!date) return '—';
  const sameDay = date.toDateString() === now.toDateString();
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const time = date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  if (sameDay) return time;
  if (date.toDateString() === yesterday.toDateString()) return `hier ${time}`;
  return date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
}

export function fmtDateTime(input: string | number | Date | null | undefined): string {
  const date = toDate(input);
  if (!date) return '—';
  return date.toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

export function fmtDuration(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined || seconds < 0) return '—';
  if (seconds < 60) return `${seconds} s`;
  const min = Math.floor(seconds / 60);
  const sec = seconds % 60;
  if (min < 60) return sec ? `${min} min ${sec}` : `${min} min`;
  const h = Math.floor(min / 60);
  return `${h} h ${min % 60}`;
}

export function fmtUptime(seconds: number | null | undefined): string {
  if (!seconds || seconds <= 0) return '—';
  const d = Math.floor(seconds / 86400);
  const h = Math.floor((seconds % 86400) / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  if (d > 0) return `${d} j ${h} h`;
  if (h > 0) return `${h} h ${m} min`;
  return `${m} min`;
}

const TASK_LABELS: Record<string, string> = {
  vzstart: 'Démarrage',
  vzstop: 'Arrêt forcé',
  vzshutdown: 'Arrêt',
  vzreboot: 'Redémarrage',
  qmstart: 'Démarrage',
  qmstop: 'Arrêt forcé',
  qmshutdown: 'Arrêt',
  qmreboot: 'Redémarrage',
  qmreset: 'Réinitialisation',
  vzdump: 'Sauvegarde vzdump',
  vzsnapshot: 'Snapshot',
  qmsnapshot: 'Snapshot',
  vzrollback: 'Restauration de snapshot',
  qmrollback: 'Restauration de snapshot',
  vzdelsnapshot: 'Suppression de snapshot',
  qmdelsnapshot: 'Suppression de snapshot',
  vzcreate: 'Création',
  qmcreate: 'Création',
  vzmigrate: 'Migration',
  qmigrate: 'Migration',
  aptupdate: 'Mise à jour APT',
  imgcopy: 'Copie de disque',
  vncproxy: 'Console',
  vncshell: 'Console',
  termproxy: 'Console',
};

export function taskLabel(type: string): string {
  return TASK_LABELS[type] ?? type;
}

export function isTaskOk(status: string): boolean {
  return status === 'OK' || status === '' || status.startsWith('WARNINGS');
}
