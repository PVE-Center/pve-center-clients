/**
 * Ouvre une URL externe (console Proxmox…) dans le navigateur du système.
 * Tauri : passe par le plugin shell (`shell:allow-open`) ; Web et Android : nouvel onglet.
 */
interface TauriInternals {
  invoke?: (cmd: string, args?: Record<string, unknown>) => Promise<unknown>;
}

export function openExternal(url: string): boolean {
  if (!url) return false;
  const internals = (window as unknown as { __TAURI_INTERNALS__?: TauriInternals }).__TAURI_INTERNALS__;
  if (internals?.invoke) {
    void internals.invoke('plugin:shell|open', { path: url }).catch(() => {
      window.open(url, '_blank', 'noopener,noreferrer');
    });
    return true;
  }
  window.open(url, '_blank', 'noopener,noreferrer');
  return true;
}
