import { useEffect, useState } from 'react';

/**
 * Routage par hash (`#/guests/pve1/lxc/102`) : fonctionne à l'identique servi par FastAPI,
 * dans Tauri (Windows/Linux) et dans Capacitor (Android), sans configuration serveur.
 */
export type Route =
  | { name: 'home' }
  | { name: 'guests' }
  | { name: 'guest'; node: string; type: 'lxc' | 'qemu'; vmid: number }
  | { name: 'storage' }
  | { name: 'services' }
  | { name: 'media' }
  | { name: 'alerts' }
  | { name: 'updates' }
  | { name: 'users' };

export type RouteName = Route['name'];

const SIMPLE_ROUTES: Record<string, RouteName> = {
  '': 'home',
  guests: 'guests',
  storage: 'storage',
  services: 'services',
  media: 'media',
  alerts: 'alerts',
  updates: 'updates',
  users: 'users',
};

export function parseHash(hash: string): Route {
  const clean = hash.replace(/^#\/?/, '').replace(/\/+$/, '');
  const parts = clean.split('/').filter(Boolean).map((p) => decodeURIComponent(p));
  if (parts[0] === 'guests' && parts.length === 4) {
    const [, node, type, vmidRaw] = parts;
    const vmid = Number(vmidRaw);
    if ((type === 'lxc' || type === 'qemu') && Number.isInteger(vmid) && vmid > 0) {
      return { name: 'guest', node, type, vmid };
    }
  }
  const simple = SIMPLE_ROUTES[parts[0] ?? ''];
  if (simple && simple !== 'guest' && parts.length <= 1) {
    return { name: simple } as Route;
  }
  return { name: 'home' };
}

export function routeHref(route: Route): string {
  if (route.name === 'guest') {
    return `#/guests/${encodeURIComponent(route.node || '-')}/${route.type}/${route.vmid}`;
  }
  return route.name === 'home' ? '#/' : `#/${route.name}`;
}

export function navigate(route: Route): void {
  const href = routeHref(route);
  if (window.location.hash !== href) {
    window.location.hash = href;
  }
  window.scrollTo({ top: 0 });
}

export function useRoute(): Route {
  const [route, setRoute] = useState<Route>(() => parseHash(window.location.hash));
  useEffect(() => {
    const onChange = () => setRoute(parseHash(window.location.hash));
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return route;
}

export function isSectionActive(current: Route, target: RouteName): boolean {
  if (target === 'guests') return current.name === 'guests' || current.name === 'guest';
  return current.name === target;
}
