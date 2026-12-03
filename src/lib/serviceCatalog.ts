import type { ServiceAuthType, ServiceProtocol } from '../types';

/**
 * Catalogue d'applications homelab prêtes à l'emploi pour « Ajouter un service ».
 * Chaque modèle préremplit le protocole, le port, le chemin de santé et l'icône :
 * il ne reste qu'à saisir l'adresse IP ou le nom d'hôte.
 * Ce fichier est identique dans pve-panel/frontend et pve-center-clients (et transposé en Swift).
 */
export interface ServiceTemplate {
  id: string;
  name: string;
  category: string;
  icon: string;
  description: string;
  protocol: ServiceProtocol;
  port?: number;
  scheme?: 'http' | 'https';
  /** Chemin vérifié par la sonde (sans hôte), ex. `/api/health`. */
  healthPath?: string;
  expectedStatus?: number;
  authType?: ServiceAuthType;
  authHeaderName?: string;
  jsonMetricPath?: string;
  /** Aide affichée quand la sonde a besoin d'une clé d'API. */
  tokenHint?: string;
}

export const SERVICE_CATALOG_CATEGORIES = [
  'Médias',
  'Téléchargements',
  'Photos & fichiers',
  'Réseau & DNS',
  'Sécurité & accès',
  'Supervision',
  'Domotique',
  'Développement',
  'Bases de données',
  'Infrastructure',
  'Productivité & jeux',
] as const;

const http = (
  id: string,
  name: string,
  category: string,
  icon: string,
  description: string,
  port: number,
  healthPath = '/',
  extra: Partial<ServiceTemplate> = {}
): ServiceTemplate => ({
  id,
  name,
  category,
  icon,
  description,
  protocol: 'http_rest',
  port,
  scheme: 'http',
  healthPath,
  expectedStatus: 200,
  ...extra,
});

const json = (
  id: string,
  name: string,
  category: string,
  icon: string,
  description: string,
  port: number,
  healthPath: string,
  jsonMetricPath: string,
  extra: Partial<ServiceTemplate> = {}
): ServiceTemplate => ({
  ...http(id, name, category, icon, description, port, healthPath, extra),
  protocol: 'json_metrics',
  jsonMetricPath,
});

const tcp = (id: string, name: string, category: string, icon: string, description: string, port: number): ServiceTemplate => ({
  id,
  name,
  category,
  icon,
  description,
  protocol: 'tcp_port',
  port,
});

const ARR_KEY = 'Clé API : Paramètres › Général › Sécurité (en-tête X-Api-Key).';

export const SERVICE_CATALOG: ServiceTemplate[] = [
  // Médias
  http('jellyfin', 'Jellyfin', 'Médias', 'jellyfin', 'Serveur multimédia libre', 8096, '/health'),
  http('plex', 'Plex', 'Médias', 'plex', 'Serveur multimédia', 32400, '/identity'),
  http('emby', 'Emby', 'Médias', 'lucide:Film', 'Serveur multimédia', 8096, '/emby/System/Ping'),
  json('jellyseerr', 'Jellyseerr', 'Médias', 'jellyseerr', 'Demandes de films et séries', 5055, '/api/v1/status', 'version=version'),
  json('overseerr', 'Overseerr', 'Médias', 'jellyseerr', 'Demandes de films et séries (Plex)', 5055, '/api/v1/status', 'version=version'),
  http('stremio', 'Stremio', 'Médias', 'stremio', 'Serveur de streaming Stremio', 11470, '/'),
  http('navidrome', 'Navidrome', 'Médias', 'lucide:Play', 'Streaming musical', 4533, '/ping'),
  http('audiobookshelf', 'Audiobookshelf', 'Médias', 'lucide:Tv', 'Livres audio et podcasts', 13378, '/healthcheck'),
  http('kavita', 'Kavita', 'Médias', 'lucide:LayoutGrid', 'Bibliothèque de livres et mangas', 5000, '/api/health'),
  http('tautulli', 'Tautulli', 'Médias', 'lucide:Activity', 'Statistiques Plex', 8181, '/status'),

  // Téléchargements
  json('radarr', 'Radarr', 'Téléchargements', 'radarr', 'Gestion des films', 7878, '/ping', 'status=status', { tokenHint: ARR_KEY }),
  json('sonarr', 'Sonarr', 'Téléchargements', 'sonarr', 'Gestion des séries', 8989, '/ping', 'status=status', { tokenHint: ARR_KEY }),
  json('lidarr', 'Lidarr', 'Téléchargements', 'lucide:Download', 'Gestion de la musique', 8686, '/ping', 'status=status', { tokenHint: ARR_KEY }),
  json('readarr', 'Readarr', 'Téléchargements', 'lucide:Download', 'Gestion des livres', 8787, '/ping', 'status=status', { tokenHint: ARR_KEY }),
  json('prowlarr', 'Prowlarr', 'Téléchargements', 'prowlarr', 'Gestion des indexeurs', 9696, '/ping', 'status=status', { tokenHint: ARR_KEY }),
  http('bazarr', 'Bazarr', 'Téléchargements', 'lucide:Search', 'Sous-titres automatiques', 6767, '/'),
  http('qbittorrent', 'qBittorrent', 'Téléchargements', 'qbittorrent', 'Client BitTorrent', 8080, '/'),
  http('transmission', 'Transmission', 'Téléchargements', 'lucide:Download', 'Client BitTorrent', 9091, '/transmission/web/'),
  http('sabnzbd', 'SABnzbd', 'Téléchargements', 'lucide:Download', 'Client Usenet', 8080, '/'),
  http('nzbget', 'NZBGet', 'Téléchargements', 'lucide:Download', 'Client Usenet', 6789, '/', { expectedStatus: 401 }),

  // Photos & fichiers
  json('immich', 'Immich', 'Photos & fichiers', 'immich', 'Photos et vidéos', 2283, '/api/server/ping', 'res=res'),
  json('nextcloud', 'Nextcloud', 'Photos & fichiers', 'nextcloud', 'Cloud personnel', 80, '/status.php', 'version=versionstring,maintenance=maintenance'),
  json('photoprism', 'PhotoPrism', 'Photos & fichiers', 'lucide:Sparkles', 'Galerie photo avec IA', 2342, '/api/v1/status', 'status=status'),
  http('paperless', 'Paperless-ngx', 'Photos & fichiers', 'lucide:HardDrive', 'Gestion documentaire', 8000, '/accounts/login/'),
  json('syncthing', 'Syncthing', 'Photos & fichiers', 'lucide:Cloud', 'Synchronisation de fichiers', 8384, '/rest/noauth/health', 'status=status'),
  json('filebrowser', 'File Browser', 'Photos & fichiers', 'lucide:HardDrive', 'Explorateur de fichiers web', 8080, '/health', 'status=status'),
  http('seafile', 'Seafile', 'Photos & fichiers', 'lucide:Cloud', 'Synchronisation de fichiers', 8000, '/api2/ping/'),

  // Réseau & DNS
  http('adguard', 'AdGuard Home', 'Réseau & DNS', 'adguard', 'Blocage DNS des publicités', 80, '/'),
  http('pihole', 'Pi-hole', 'Réseau & DNS', 'pihole', 'Blocage DNS des publicités', 80, '/admin/'),
  http('npm', 'Nginx Proxy Manager', 'Réseau & DNS', 'npm', 'Reverse proxy et certificats', 81, '/api/'),
  http('traefik', 'Traefik', 'Réseau & DNS', 'traefik', 'Reverse proxy (point /ping activé)', 8080, '/ping'),
  http('zoraxy', 'Zoraxy', 'Réseau & DNS', 'zoraxy', 'Reverse proxy', 8000, '/'),
  http('wg-easy', 'WireGuard (wg-easy)', 'Réseau & DNS', 'lucide:Shield', 'VPN WireGuard', 51821, '/'),
  http('technitium', 'Technitium DNS', 'Réseau & DNS', 'lucide:Globe', 'Serveur DNS', 5380, '/'),
  tcp('unbound', 'Unbound', 'Réseau & DNS', 'lucide:Globe', 'Résolveur DNS récursif', 53),
  http('unifi', 'UniFi Network', 'Réseau & DNS', 'lucide:Wifi', 'Contrôleur Wi-Fi Ubiquiti', 8443, '/status', { scheme: 'https' }),
  http('opnsense', 'OPNsense / pfSense', 'Réseau & DNS', 'lucide:Router', 'Pare-feu', 443, '/', { scheme: 'https' }),
  http('freebox', 'Freebox OS', 'Réseau & DNS', 'freebox', 'Box Free', 80, '/'),

  // Sécurité & accès
  http('vaultwarden', 'Vaultwarden', 'Sécurité & accès', 'vaultwarden', 'Gestionnaire de mots de passe', 80, '/alive'),
  http('authentik', 'Authentik', 'Sécurité & accès', 'authentik', 'Fournisseur d’identité (SSO)', 9000, '/-/health/live/', { expectedStatus: 204 }),
  json('authelia', 'Authelia', 'Sécurité & accès', 'lucide:Lock', 'Authentification et 2FA', 9091, '/api/health', 'status=status'),
  http('keycloak', 'Keycloak', 'Sécurité & accès', 'lucide:Lock', 'Gestion des identités', 8080, '/'),
  http('crowdsec', 'CrowdSec', 'Sécurité & accès', 'lucide:Shield', 'Détection d’intrusions (LAPI)', 8080, '/health'),

  // Supervision
  http('uptime-kuma', 'Uptime Kuma', 'Supervision', 'uptime-kuma', 'Supervision de disponibilité', 3001, '/'),
  json('grafana', 'Grafana', 'Supervision', 'grafana', 'Tableaux de bord', 3000, '/api/health', 'database=database,version=version'),
  http('prometheus', 'Prometheus', 'Supervision', 'lucide:Activity', 'Base de métriques', 9090, '/-/healthy'),
  json('netdata', 'Netdata', 'Supervision', 'lucide:Activity', 'Métriques temps réel', 19999, '/api/v1/info', 'version=version'),
  json('portainer', 'Portainer', 'Supervision', 'portainer', 'Gestion Docker', 9443, '/api/system/status', 'version=Version', { scheme: 'https' }),
  http('dozzle', 'Dozzle', 'Supervision', 'docker', 'Logs Docker en direct', 8080, '/healthcheck'),
  http('glances', 'Glances', 'Supervision', 'lucide:Cpu', 'Monitoring système', 61208, '/api/4/status'),
  http('homepage', 'Homepage', 'Supervision', 'homepage', 'Page d’accueil homelab', 3000, '/'),
  http('homarr', 'Homarr', 'Supervision', 'lucide:LayoutGrid', 'Page d’accueil homelab', 7575, '/'),

  // Domotique
  http('home-assistant', 'Home Assistant', 'Domotique', 'home-assistant', 'Domotique', 8123, '/manifest.json'),
  http('node-red', 'Node-RED', 'Domotique', 'lucide:Webhook', 'Automatisations', 1880, '/'),
  http('zigbee2mqtt', 'Zigbee2MQTT', 'Domotique', 'lucide:Radar', 'Passerelle Zigbee', 8080, '/'),
  tcp('mosquitto', 'Mosquitto (MQTT)', 'Domotique', 'lucide:Radar', 'Broker MQTT', 1883),
  http('esphome', 'ESPHome', 'Domotique', 'lucide:Cpu', 'Firmwares ESP32/ESP8266', 6052, '/'),
  json('frigate', 'Frigate', 'Domotique', 'lucide:Tv', 'Vidéosurveillance (NVR)', 5000, '/api/stats', 'service.version'),

  // Développement
  http('gitea', 'Gitea', 'Développement', 'gitea', 'Forge Git', 3000, '/api/healthz'),
  http('forgejo', 'Forgejo', 'Développement', 'gitea', 'Forge Git', 3000, '/api/healthz'),
  http('gitlab', 'GitLab', 'Développement', 'lucide:Terminal', 'Forge Git et CI', 80, '/-/health'),
  http('code-server', 'code-server', 'Développement', 'lucide:Terminal', 'VS Code dans le navigateur', 8443, '/healthz'),
  http('jenkins', 'Jenkins', 'Développement', 'lucide:Terminal', 'Intégration continue', 8080, '/login'),

  // Bases de données
  tcp('postgres', 'PostgreSQL', 'Bases de données', 'lucide:Database', 'Base de données SQL', 5432),
  tcp('mariadb', 'MariaDB / MySQL', 'Bases de données', 'lucide:Database', 'Base de données SQL', 3306),
  tcp('redis', 'Redis', 'Bases de données', 'lucide:Database', 'Cache clé-valeur', 6379),
  tcp('mongodb', 'MongoDB', 'Bases de données', 'lucide:Database', 'Base de données NoSQL', 27017),
  json('influxdb', 'InfluxDB', 'Bases de données', 'lucide:Database', 'Séries temporelles', 8086, '/health', 'status=status'),

  // Infrastructure
  http('proxmox', 'Proxmox VE', 'Infrastructure', 'proxmox', 'Hyperviseur', 8006, '/', { scheme: 'https' }),
  http('pbs', 'Proxmox Backup Server', 'Infrastructure', 'proxmox', 'Sauvegardes Proxmox', 8007, '/', { scheme: 'https' }),
  http('truenas', 'TrueNAS', 'Infrastructure', 'lucide:HardDrive', 'NAS ZFS', 80, '/'),
  http('synology', 'Synology DSM', 'Infrastructure', 'lucide:HardDrive', 'NAS Synology', 5000, '/'),
  http('unraid', 'Unraid', 'Infrastructure', 'lucide:HardDrive', 'NAS Unraid', 80, '/'),
  tcp('ssh', 'Serveur SSH', 'Infrastructure', 'lucide:Terminal', 'Accès SSH', 22),
  {
    id: 'ping',
    name: 'Machine (ping)',
    category: 'Infrastructure',
    icon: 'lucide:Server',
    description: 'Disponibilité réseau d’une machine',
    protocol: 'icmp_ping',
  },
  {
    id: 'heartbeat',
    name: 'Tâche planifiée (heartbeat)',
    category: 'Infrastructure',
    icon: 'lucide:Webhook',
    description: 'Un script cron ou une sauvegarde qui signale qu’il a tourné',
    protocol: 'webhook_ingest',
  },

  // Productivité & jeux
  http('pelican', 'Pelican Panel', 'Productivité & jeux', 'pelican', 'Panneau de serveurs de jeux', 80, '/'),
  tcp('minecraft', 'Serveur Minecraft', 'Productivité & jeux', 'lucide:Gamepad2', 'Serveur de jeu', 25565),
  json('mealie', 'Mealie', 'Productivité & jeux', 'lucide:LayoutGrid', 'Recettes de cuisine', 9000, '/api/app/about', 'version=version'),
  json('stirling-pdf', 'Stirling PDF', 'Productivité & jeux', 'lucide:LayoutGrid', 'Outils PDF', 8080, '/api/v1/info/status', 'status=status'),
  http('actual', 'Actual Budget', 'Productivité & jeux', 'lucide:LayoutGrid', 'Budget personnel', 5006, '/'),
  json('vikunja', 'Vikunja', 'Productivité & jeux', 'lucide:LayoutGrid', 'Listes de tâches', 3456, '/api/v1/info', 'version=version'),
];

/** URLs proposées pour un modèle et une adresse (IP ou nom d'hôte). */
export function templateUrls(template: ServiceTemplate, address: string): { url: string; healthUrl: string } {
  const host = address.trim().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
  if (!host || (template.protocol !== 'http_rest' && template.protocol !== 'json_metrics')) {
    return { url: '', healthUrl: '' };
  }
  const scheme = template.scheme ?? 'http';
  const defaultPort = scheme === 'https' ? 443 : 80;
  const hasPort = /:\d+$/.test(host);
  const base = `${scheme}://${host}${!hasPort && template.port && template.port !== defaultPort ? `:${template.port}` : ''}`;
  return { url: base, healthUrl: `${base}${template.healthPath ?? '/'}` };
}

export function searchServiceCatalog(query: string, category: string | null): ServiceTemplate[] {
  const q = query
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim();
  return SERVICE_CATALOG.filter((t) => {
    if (category && t.category !== category) return false;
    if (!q) return true;
    const hay = `${t.name} ${t.description} ${t.category} ${t.id}`
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase();
    return hay.includes(q);
  });
}
