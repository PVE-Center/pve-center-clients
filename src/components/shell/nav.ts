import {
  ArrowUpCircle,
  Bell,
  Box,
  Clapperboard,
  Database,
  House,
  LayoutGrid,
  Users,
  type LucideIcon,
} from 'lucide-react';
import type { RouteName } from '../../lib/router';

export interface NavItem {
  route: RouteName;
  label: string;
  icon: LucideIcon;
  badge?: string;
  badgeTone?: 'crit' | 'neutral';
}

export interface NavGroup {
  label?: string;
  items: NavItem[];
}

export interface NavCounts {
  guests: number;
  services: number;
  activeIncidents: number;
  updates: number;
  pendingRequests: number;
}

export const PAGE_TITLES: Record<RouteName, string> = {
  home: 'Accueil',
  guests: 'Invités',
  guest: 'Invités',
  storage: 'Stockage',
  services: 'Services',
  media: 'Médias & opérations',
  alerts: 'Alertes',
  updates: 'Mises à jour',
  users: 'Utilisateurs',
};

export function buildNavGroups(counts: NavCounts): NavGroup[] {
  const num = (n: number) => (n > 0 ? String(n) : undefined);
  return [
    { items: [{ route: 'home', label: 'Accueil', icon: House }] },
    {
      label: 'Infrastructure',
      items: [
        { route: 'guests', label: 'Invités', icon: Box, badge: num(counts.guests) },
        { route: 'storage', label: 'Stockage', icon: Database },
      ],
    },
    {
      label: 'Applications',
      items: [
        { route: 'services', label: 'Services', icon: LayoutGrid, badge: num(counts.services) },
        { route: 'media', label: 'Médias', icon: Clapperboard, badge: num(counts.pendingRequests) },
        { route: 'users', label: 'Utilisateurs', icon: Users },
      ],
    },
    {
      label: 'Supervision',
      items: [
        {
          route: 'alerts',
          label: 'Alertes',
          icon: Bell,
          badge: num(counts.activeIncidents),
          badgeTone: counts.activeIncidents > 0 ? 'crit' : 'neutral',
        },
        { route: 'updates', label: 'Mises à jour', icon: ArrowUpCircle, badge: num(counts.updates) },
      ],
    },
  ];
}
