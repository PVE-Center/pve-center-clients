import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  SlidersHorizontal,
  TriangleAlert,
} from 'lucide-react';
import { CategoryServiceModal } from './components/CategoryServiceModal';
import { ConfirmModal } from './components/ConfirmModal';
import { CustomServiceModal } from './components/CustomServiceModal';
import { IncidentsSection } from './components/IncidentsSection';
import { NotificationsModal } from './components/NotificationsModal';
import { OnboardingModal } from './components/OnboardingModal';
import { OperationsSection } from './components/OperationsSection';
import { AuthLoginModal, ServerConfigModal } from './components/ServerConfigModal';
import { ServiceCard } from './components/ServiceCard';
import { SetupWizardModal } from './components/SetupWizardModal';
import { StorageSection } from './components/StorageSection';
import { UpdatesSection } from './components/UpdatesSection';
import { UsersSection } from './components/UsersSection';
import { YamlConfigEditorModal } from './components/YamlConfigEditorModal';
import { CommandPalette, type PaletteAction } from './components/shell/CommandPalette';
import { MobileNav } from './components/shell/MobileNav';
import { SettingsPanel } from './components/shell/SettingsPanel';
import { Sidebar } from './components/shell/Sidebar';
import { TopBar, type Crumb } from './components/shell/TopBar';
import { PAGE_TITLES, buildNavGroups } from './components/shell/nav';
import { GuestDetailPage } from './pages/GuestDetailPage';
import { GuestsPage } from './pages/GuestsPage';
import { HomePage } from './pages/HomePage';
import {
  clearAuthToken,
  getServerUrl,
  isDemoMode,
  isNativePlatform,
} from './lib/apiClient';
import { acknowledgeIncident } from './lib/pveApi';
import { realtimeClient } from './lib/realtimeClient';
import { routeHref, useRoute } from './lib/router';
import {
  applyThemePreference,
  getThemePreference,
  subscribeSystemTheme,
  type ThemePreference,
} from './lib/theme';
import type {
  AuthUser,
  CustomServiceItem,
  CustomServiceTestResponse,
  IncidentsResponse,
  OnboardingStatusResponse,
  OpsOverview,
  PveAction,
  PveOverview,
  PveResource,
  RealtimeEvent,
  RealtimeTransportMode,
  ServiceCategory,
  ServiceHealthStatus,
  ServiceItem,
  SetupStatusResponse,
  UpdatesOverviewResponse,
  UsersOverview,
  WidgetsMap,
} from './types';
import {
  checkAndInstallDesktopUpdate,
  isTauriDesktop,
  type DesktopUpdateCheckResult,
} from './lib/updater';

const AUTH_MODE_LABELS: Record<string, string> = {
  tailscale_serve: 'Tailscale',
  api_token: 'jeton API',
  session: 'session PIN',
  dev_bypass: 'mode dev',
  demo: 'démo',
};

export function App() {
  const [theme, setTheme] = useState<ThemePreference>(() => getThemePreference());
  const [user, setUser] = useState<AuthUser | null>(null);
  const [pveOverview, setPveOverview] = useState<PveOverview | null>(null);
  const [categories, setCategories] = useState<ServiceCategory[]>([]);
  const [customServices, setCustomServices] = useState<CustomServiceItem[]>([]);
  const [widgets, setWidgets] = useState<WidgetsMap>({});
  const [usersOverview, setUsersOverview] = useState<UsersOverview | null>(null);
  const [opsOverview, setOpsOverview] = useState<OpsOverview | null>(null);
  const [incidentsData, setIncidentsData] = useState<IncidentsResponse | null>(null);
  const [updatesOverview, setUpdatesOverview] = useState<UpdatesOverviewResponse | null>(null);
  const [desktopUpdateState, setDesktopUpdateState] = useState<DesktopUpdateCheckResult | null>(null);
  const [checkingDesktopUpdate, setCheckingDesktopUpdate] = useState(false);
  const [onboardingStatus, setOnboardingStatus] = useState<OnboardingStatusResponse | null>(null);
  const [setupStatus, setSetupStatus] = useState<SetupStatusResponse | null>(null);

  const route = useRoute();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [guestRefreshSignal, setGuestRefreshSignal] = useState(0);
  const [search, setSearch] = useState('');
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [realtimeStatus, setRealtimeStatus] = useState<RealtimeTransportMode>('disconnected');

  const [authError, setAuthError] = useState<string | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [serverModalOpen, setServerModalOpen] = useState<boolean>(
    () => isNativePlatform() && !getServerUrl() && !isDemoMode()
  );
  const [serverModalHint, setServerModalHint] = useState<string | null>(null);

  const [onboardingModalOpen, setOnboardingModalOpen] = useState(false);
  const [setupModalOpen, setSetupModalOpen] = useState(false);
  const [yamlModalOpen, setYamlModalOpen] = useState(false);
  const [notificationsModalOpen, setNotificationsModalOpen] = useState(false);
  const [customServiceModalState, setCustomServiceModalState] = useState<{
    open: boolean;
    service: CustomServiceItem | null;
  }>({ open: false, service: null });
  const [categoryServiceModalState, setCategoryServiceModalState] = useState<{
    open: boolean;
    service: ServiceItem | null;
    categoryName: string;
  }>({ open: false, service: null, categoryName: '' });

  const hasLoadedOnceRef = useRef(false);
  const autoPromptedOnboardingRef = useRef(false);
  const [selectedPveNode, setSelectedPveNode] = useState<string>('');
  const selectedPveNodeRef = useRef<string>('');
  const pveReqSeqRef = useRef(0);

  const [pendingAction, setPendingAction] = useState<{
    resource: PveResource;
    action: PveAction;
  } | null>(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [toast, setToast] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const handleThemeChange = useCallback((next: ThemePreference) => {
    setTheme(next);
    applyThemePreference(next);
  }, []);

  useEffect(() => {
    applyThemePreference(theme);
    return subscribeSystemTheme(() => {
      // Theme DOM classes updated by subscribeSystemTheme
    });
  }, [theme]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    setMoreOpen(false);
  }, [route]);

  const fetchUsersOnly = useCallback(async () => {
    const resp = await fetch('/api/users');
    if (resp.ok) setUsersOverview(await resp.json());
  }, []);

  const fetchOpsOnly = useCallback(async () => {
    const resp = await fetch('/api/ops/overview');
    if (resp.ok) setOpsOverview(await resp.json());
  }, []);

  const fetchIncidentsOnly = useCallback(async () => {
    const resp = await fetch('/api/incidents?limit=50');
    if (resp.ok) setIncidentsData(await resp.json());
  }, []);

  const fetchUpdatesOnly = useCallback(async () => {
    const resp = await fetch('/api/updates/overview');
    if (resp.ok) setUpdatesOverview(await resp.json());
  }, []);

  const fetchServicesOnly = useCallback(async () => {
    const [svcResp, csResp] = await Promise.all([
      fetch('/api/services'),
      fetch('/api/custom-services'),
    ]);
    if (svcResp.ok) {
      const svcData = await svcResp.json();
      setCategories(svcData.categories || []);
      if (!csResp.ok && Array.isArray(svcData.custom_services)) {
        setCustomServices(svcData.custom_services);
      }
    }
    if (csResp.ok) {
      const csData = await csResp.json();
      setCustomServices(csData.services || []);
    }
  }, []);

  const fetchAllData = useCallback(async () => {
    if (isNativePlatform() && !getServerUrl() && !isDemoMode()) {
      setServerModalHint(
        'Configurez votre URL Tailscale Serve ou activez le Mode Démo interactif pour explorer l’application.'
      );
      setServerModalOpen(true);
      return;
    }

    setIsRefreshing(true);
    try {
      const [onbResp, meResp] = await Promise.all([
        fetch('/api/onboarding/status'),
        fetch('/api/me'),
      ]);

      let nextOnboarding: OnboardingStatusResponse | null = null;
      if (onbResp.ok) {
        nextOnboarding = (await onbResp.json()) as OnboardingStatusResponse;
        setOnboardingStatus(nextOnboarding);
        const urlForcesOnboarding =
          typeof window !== 'undefined' &&
          new URLSearchParams(window.location.search).get('onboarding') === '1';

        if (
          ((!nextOnboarding.is_configured && !isDemoMode()) || urlForcesOnboarding) &&
          !autoPromptedOnboardingRef.current
        ) {
          autoPromptedOnboardingRef.current = true;
          setOnboardingModalOpen(true);
        }
      }

      if (meResp.status === 401) {
        setUser(null);
        // Only prompt LAN login modal if server is already configured (first-run onboarding runs unauthenticated)
        if (nextOnboarding?.is_configured !== false) {
          setAuthModalOpen(true);
        }
        return;
      }

      if (meResp.status === 403) {
        const err = await meResp.json().catch(() => ({}));
        setAuthError(err.detail || 'Accès refusé par le middleware Tailscale SSO.');
        return;
      }

      if (!meResp.ok) {
        throw new Error(`HTTP ${meResp.status}`);
      }

      setAuthModalOpen(false);
      setAuthError(null);
      const currentUser = (await meResp.json()) as AuthUser;
      setUser(currentUser);

      const activeNode = selectedPveNodeRef.current.trim();
      const pveOverviewUrl = activeNode
        ? `/api/pve/overview?node=${encodeURIComponent(activeNode)}`
        : '/api/pve/overview';
      const pveReqSeq = ++pveReqSeqRef.current;

      const [pveResp, svcResp, csResp, widResp, usrResp, opsResp, incResp, updResp, setupResp] =
        await Promise.all([
          fetch(pveOverviewUrl),
          fetch('/api/services'),
          fetch('/api/custom-services'),
          fetch('/api/widgets/all'),
          fetch('/api/users'),
          fetch('/api/ops/overview'),
          fetch('/api/incidents?limit=50'),
          fetch('/api/updates/overview'),
          fetch('/api/setup/status'),
        ]);

      if (pveResp.ok && pveReqSeq === pveReqSeqRef.current) {
        setPveOverview(await pveResp.json());
      }
      if (svcResp.ok) {
        const svcData = await svcResp.json();
        setCategories(svcData.categories || []);
        if (!csResp.ok && Array.isArray(svcData.custom_services)) {
          setCustomServices(svcData.custom_services);
        }
      }
      if (csResp.ok) {
        const csData = await csResp.json();
        setCustomServices(csData.services || []);
      }
      if (widResp.ok) setWidgets(await widResp.json());
      if (usrResp.ok) setUsersOverview(await usrResp.json());
      if (opsResp.ok) setOpsOverview(await opsResp.json());
      if (incResp.ok) setIncidentsData(await incResp.json());
      if (updResp.ok) setUpdatesOverview(await updResp.json());
      if (setupResp.ok) {
        setSetupStatus((await setupResp.json()) as SetupStatusResponse);
      }

      hasLoadedOnceRef.current = true;
      setLastUpdated(new Date());
      setServerModalHint(null);
    } catch {
      if (!hasLoadedOnceRef.current) {
        setServerModalHint(
          'Impossible de joindre le serveur. Vérifiez la connexion réseau, Tailscale ou passez en Mode Démo interactif.'
        );
        setServerModalOpen(true);
      } else {
        setToast({
          type: 'error',
          message: 'Impossible de joindre le backend FastAPI.',
        });
      }
    } finally {
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void fetchAllData();
  }, [fetchAllData]);

  useEffect(() => {
    if (!autoRefresh) return;
    const timer = window.setInterval(() => {
      if (!authModalOpen) {
        void fetchAllData();
      }
    }, 5000);
    return () => window.clearInterval(timer);
  }, [autoRefresh, authModalOpen, fetchAllData]);

  // Connect RealtimeClient (WS with SSE fallback) once authenticated or in Demo mode
  useEffect(() => {
    const unsubStatus = realtimeClient.onStatusChange(setRealtimeStatus);
    const unsubAuth = realtimeClient.onAuthRequired(() => {
      setAuthModalOpen(true);
    });
    const unsubEvents = realtimeClient.subscribe((event: RealtimeEvent) => {
      const payload = event.payload || {};
      if (event.type === 'service_status_changed') {
        const svcId = String(payload.service_id || '');
        const nextStatus = (payload.status as ServiceHealthStatus) || 'unknown';
        const isOnline = nextStatus === 'up';
        const nextLatency =
          typeof payload.latency_ms === 'number' ? payload.latency_ms : null;
        const nextMessage = typeof payload.message === 'string' ? payload.message : '';
        const nextMetrics =
          payload.metrics && typeof payload.metrics === 'object'
            ? (payload.metrics as Record<string, string | number | boolean | null>)
            : undefined;

        if (svcId) {
          setCategories((prev) =>
            prev.map((cat) => ({
              ...cat,
              services: cat.services.map((svc) =>
                svc.id === svcId
                  ? {
                      ...svc,
                      online: isOnline,
                      status: nextStatus,
                      latency_ms: nextLatency,
                      message: nextMessage || svc.message,
                      metrics: nextMetrics ?? svc.metrics,
                    }
                  : svc
              ),
            }))
          );
          setCustomServices((prev) =>
            prev.map((svc) =>
              svc.id === svcId
                ? {
                    ...svc,
                    online: isOnline,
                    status: nextStatus,
                    latency_ms: nextLatency,
                    message: nextMessage || svc.message,
                    metrics: nextMetrics ?? svc.metrics,
                  }
                : svc
            )
          );
        }
        void fetchIncidentsOnly();
      } else if (event.type === 'alert_triggered') {
        const svcName = String(payload.service_name || payload.service_id || 'Service');
        const msg = String(payload.message || 'Service hors ligne');
        setToast({ type: 'error', message: `Alerte : ${svcName} — ${msg}` });
        void fetchIncidentsOnly();
        void fetchServicesOnly();
      } else if (event.type === 'alert_resolved') {
        const svcName = String(payload.service_name || payload.service_id || 'Service');
        setToast({
          type: 'success',
          message: `Rétabli : ${svcName} est de nouveau opérationnel.`,
        });
        void fetchIncidentsOnly();
        void fetchServicesOnly();
      } else if (event.type === 'incident_acknowledged') {
        const incId = String(payload.incident_id || '');
        const ackAt =
          typeof payload.acknowledged_at === 'string'
            ? payload.acknowledged_at
            : new Date().toISOString();
        if (incId) {
          setIncidentsData((prev) =>
            prev
              ? {
                  ...prev,
                  incidents: prev.incidents.map((inc) =>
                    inc.id === incId
                      ? { ...inc, acknowledged: true, acknowledged_at: ackAt }
                      : inc
                  ),
                }
              : prev
          );
        }
      } else if (event.type === 'config_reloaded') {
        void fetchAllData();
      } else if (event.type === 'update_job_progress') {
        void fetchUpdatesOnly();
      }
    });

    if (user || isDemoMode()) {
      realtimeClient.connect();
    } else {
      realtimeClient.disconnect();
    }

    return () => {
      unsubStatus();
      unsubAuth();
      unsubEvents();
    };
  }, [user, fetchAllData, fetchIncidentsOnly, fetchServicesOnly]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 4500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const handleSelectPveNode = useCallback(async (nextNode: string) => {
    const trimmed = nextNode.trim();
    setSelectedPveNode(trimmed);
    selectedPveNodeRef.current = trimmed;
    if (isNativePlatform() && !getServerUrl() && !isDemoMode()) return;

    const overviewUrl = trimmed
      ? `/api/pve/overview?node=${encodeURIComponent(trimmed)}`
      : '/api/pve/overview';
    const pveReqSeq = ++pveReqSeqRef.current;
    try {
      const resp = await fetch(overviewUrl);
      if (pveReqSeq !== pveReqSeqRef.current) return;
      if (resp.ok) {
        setPveOverview(await resp.json());
      } else {
        setToast({
          type: 'error',
          message: `Impossible de charger le nœud Proxmox (${resp.status}).`,
        });
      }
    } catch {
      if (pveReqSeq === pveReqSeqRef.current) {
        setToast({
          type: 'error',
          message: 'Erreur réseau lors du changement de nœud Proxmox.',
        });
      }
    }
  }, []);

  const handleConfirmAction = async () => {
    if (!pendingAction) return;
    setActionBusy(true);
    const { resource, action } = pendingAction;
    const activeNode = selectedPveNodeRef.current.trim();
    const targetNode =
      resource.node || (activeNode && activeNode !== '*' && activeNode !== 'all' ? activeNode : '');
    const nodeQs = targetNode ? `?node=${encodeURIComponent(targetNode)}` : '';
    try {
      const resp = await fetch(
        `/api/pve/${resource.type}/${resource.vmid}/${action}${nodeQs}`,
        { method: 'POST' }
      );
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        throw new Error(data.detail || `Erreur HTTP ${resp.status}`);
      }
      setToast({
        type: 'success',
        message: `Action "${action}" envoyée à ${resource.name} (#${resource.vmid}).`,
      });
      setPendingAction(null);
      setGuestRefreshSignal((n) => n + 1);
      window.setTimeout(() => void fetchAllData(), 1200);
    } catch (err) {
      setToast({
        type: 'error',
        message: err instanceof Error ? err.message : 'Échec de la commande Proxmox.',
      });
    } finally {
      setActionBusy(false);
    }
  };

  const orderedCustomServices = useMemo(
    () =>
      [...customServices].sort(
        (a, b) => (a.order ?? 0) - (b.order ?? 0) || a.name.localeCompare(b.name)
      ),
    [customServices]
  );

  const customServiceMap = useMemo(() => {
    const map = new Map<string, CustomServiceItem>();
    for (const svc of orderedCustomServices) {
      map.set(svc.id, svc);
    }
    return map;
  }, [orderedCustomServices]);

  const handleDeleteCustomService = async (svc: CustomServiceItem) => {
    try {
      const resp = await fetch(`/api/custom-services/${encodeURIComponent(svc.id)}`, {
        method: 'DELETE',
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        throw new Error(data.detail || `Erreur HTTP ${resp.status}`);
      }
      setToast({ type: 'success', message: `Service « ${svc.name} » supprimé.` });
      await fetchServicesOnly();
    } catch (err) {
      setToast({
        type: 'error',
        message: err instanceof Error ? err.message : 'Suppression impossible.',
      });
    }
  };

  const handleMoveCustomService = async (
    svc: CustomServiceItem,
    direction: 'up' | 'down'
  ) => {
    const idx = orderedCustomServices.findIndex((item) => item.id === svc.id);
    if (idx === -1) return;
    const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (swapIdx < 0 || swapIdx >= orderedCustomServices.length) return;

    const nextList = [...orderedCustomServices];
    const [moved] = nextList.splice(idx, 1);
    nextList.splice(swapIdx, 0, moved);
    const serviceIds = nextList.map((item) => item.id);

    setCustomServices(nextList.map((item, i) => ({ ...item, order: i })));
    try {
      const resp = await fetch('/api/custom-services/reorder', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ service_ids: serviceIds }),
      });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      await fetchServicesOnly();
    } catch {
      setToast({ type: 'error', message: 'Impossible de réordonner les services.' });
      await fetchServicesOnly();
    }
  };

  const handleMoveCategoryService = async (
    svc: ServiceItem,
    direction: 'up' | 'down'
  ) => {
    try {
      const resp = await fetch(`/api/services/items/${encodeURIComponent(svc.id)}/move`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ direction }),
      });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      await fetchServicesOnly();
    } catch {
      setToast({ type: 'error', message: 'Impossible de déplacer le service.' });
      await fetchServicesOnly();
    }
  };

  const handleTestCustomService = async (
    svc: CustomServiceItem
  ): Promise<CustomServiceTestResponse | null> => {
    try {
      const resp = await fetch(
        `/api/custom-services/${encodeURIComponent(svc.id)}/test`,
        { method: 'POST' }
      );
      const data = (await resp.json().catch(() => ({}))) as CustomServiceTestResponse & {
        detail?: string;
      };
      if (!resp.ok) {
        throw new Error(data.detail || `Erreur HTTP ${resp.status}`);
      }
      setToast({
        type: data.ok ? 'success' : 'error',
        message: `${svc.name} : ${data.message}`,
      });
      void fetchServicesOnly();
      return data;
    } catch (err) {
      setToast({
        type: 'error',
        message: err instanceof Error ? err.message : 'Échec du test.',
      });
      return null;
    }
  };

  const handleAcknowledgeIncident = async (incidentId: string) => {
    try {
      await acknowledgeIncident(incidentId);
      setToast({ type: 'success', message: 'Incident acquitté.' });
      await fetchIncidentsOnly();
    } catch (err) {
      setToast({
        type: 'error',
        message: err instanceof Error ? err.message : 'Acquittement impossible.',
      });
    }
  };

  const handleSignOut = () => {
    clearAuthToken();
    realtimeClient.disconnect();
    setUser(null);
    setAuthModalOpen(true);
  };

  if (authError) {
    return (
      <div className="flex min-h-screen items-center justify-center p-6">
        <div className="liquid-glass-elevated max-w-md rounded-3xl p-6 text-center">
          <AlertCircle className="mx-auto h-10 w-10 text-rose-500 dark:text-rose-400" />
          <h1 className="mt-3 text-lg font-semibold text-slate-900 dark:text-white">
            Accès strictement réservé
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{authError}</p>
          <button
            type="button"
            onClick={() => setServerModalOpen(true)}
            className="mt-5 inline-flex items-center gap-2 rounded-2xl border border-cyan-500/40 bg-cyan-500/20 px-4 py-2.5 text-xs font-semibold text-cyan-800 transition hover:bg-cyan-500/30 active:scale-[0.98] dark:text-cyan-100"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            Configurer serveur ou Mode Démo
          </button>
        </div>

        <ServerConfigModal
          open={serverModalOpen}
          initialMessage={serverModalHint}
          onClose={() => setServerModalOpen(false)}
          onApplied={() => {
            setServerModalOpen(false);
            setAuthError(null);
            setSelectedPveNode('');
            selectedPveNodeRef.current = '';
            hasLoadedOnceRef.current = false;
            autoPromptedOnboardingRef.current = false;
            void fetchAllData();
          }}
        />
      </div>
    );
  }

  const query = search.trim().toLowerCase();
  const filteredCategories = categories
    .map((cat) => ({
      ...cat,
      services: cat.services.filter(
        (svc) =>
          !query ||
          svc.name.toLowerCase().includes(query) ||
          svc.description.toLowerCase().includes(query) ||
          cat.name.toLowerCase().includes(query)
      ),
    }))
    .filter((cat) => cat.services.length > 0);

  const disabledCustomServices = orderedCustomServices.filter(
    (svc) =>
      !svc.enabled &&
      (!query ||
        svc.name.toLowerCase().includes(query) ||
        svc.description.toLowerCase().includes(query))
  );

  const desktopUpdateSlot = isTauriDesktop() ? (
    <div className="card flex flex-wrap items-center justify-between gap-3 p-4 text-xs">
      <div>
        <h3 className="text-sm font-semibold">Application de bureau</h3>
        <p className="text-xs text-muted">
          Mise à jour signée depuis GitHub Releases (<code>latest.json</code>).
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {desktopUpdateState?.status === 'available' ? (
          <button type="button" onClick={() => void desktopUpdateState.install()} className="btn-primary">
            <Download className="h-4 w-4" />
            Installer v{desktopUpdateState.version} et redémarrer
          </button>
        ) : (
          <button
            type="button"
            disabled={checkingDesktopUpdate}
            onClick={() => {
              setCheckingDesktopUpdate(true);
              void checkAndInstallDesktopUpdate(false).then((res) => {
                setDesktopUpdateState(res);
                setCheckingDesktopUpdate(false);
              });
            }}
            className="btn"
          >
            {checkingDesktopUpdate ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
            Vérifier les mises à jour
          </button>
        )}
        {desktopUpdateState?.status === 'up-to-date' && <span className="text-ok-fg">Application à jour</span>}
        {desktopUpdateState?.status === 'unavailable' && (
          <span className="text-warn-fg">{desktopUpdateState.message}</span>
        )}
      </div>
    </div>
  ) : null;

  const pendingSeerrCount = (opsOverview?.seerr_requests || []).filter(
    (r) => r.status === 1
  ).length;
  const activeIncidentsCount = incidentsData?.active_count ?? 0;
  const availableUpdatesCount = updatesOverview?.summary.updates_available ?? 0;
  const demoActive = isDemoMode();
  const needsSetup = Boolean(
    ((onboardingStatus && !onboardingStatus.is_configured) ||
      (setupStatus && !setupStatus.is_configured)) &&
      !demoActive
  );
  const allServices = categories.flatMap((cat) => cat.services);

  const navGroups = buildNavGroups({
    guests: pveOverview?.resources.length ?? 0,
    services: allServices.length,
    activeIncidents: activeIncidentsCount,
    updates: availableUpdatesCount,
    pendingRequests: pendingSeerrCount,
  });

  const existingCategoryNames = Array.from(
    new Set([
      ...categories.map((c) => c.name),
      ...orderedCustomServices.map((c) => c.category),
    ])
  ).filter(Boolean);

  const clusterNodes = pveOverview?.cluster_nodes ?? [];
  const serverName = onboardingStatus?.server_name || 'PVE Center';
  const onlineNodes = clusterNodes.filter((n) => n.online).length;
  const serverMeta = clusterNodes.length
    ? `${onlineNodes}/${clusterNodes.length} nœud${clusterNodes.length > 1 ? 's' : ''}${
        pveOverview?.node.pve_version
          ? ` · Proxmox ${pveOverview.node.pve_version.replace(/^pve-manager\//, '').split('/')[0]}`
          : ''
      }`
    : pveOverview?.online
      ? pveOverview.node.name
      : 'Proxmox injoignable';

  const settingsActions = {
    onOpenSetupWizard: () => setSetupModalOpen(true),
    onOpenOnboarding: () => setOnboardingModalOpen(true),
    onOpenNotifications: () => setNotificationsModalOpen(true),
    onOpenYamlEditor: () => setYamlModalOpen(true),
    onOpenServerConfig: () => setServerModalOpen(true),
    onSignOut:
      user && !demoActive && (isNativePlatform() || Boolean(getServerUrl()))
        ? handleSignOut
        : undefined,
  };

  const renderSettings = (onAction?: () => void) => (
    <SettingsPanel
      theme={theme}
      onThemeChange={handleThemeChange}
      autoRefresh={autoRefresh}
      onToggleAutoRefresh={() => setAutoRefresh((v) => !v)}
      needsSetup={needsSetup}
      onAction={onAction}
      {...settingsActions}
    />
  );

  const paletteActions: PaletteAction[] = [
    { id: 'refresh', label: 'Actualiser les données', run: () => void fetchAllData() },
    { id: 'setup', label: 'Ouvrir l’assistant de configuration', run: () => setSetupModalOpen(true) },
    { id: 'add-service', label: 'Ajouter un service', run: () => setCustomServiceModalState({ open: true, service: null }) },
    { id: 'notifications', label: 'Notifications & QR', run: () => setNotificationsModalOpen(true) },
    { id: 'yaml', label: 'Éditeur YAML', run: () => setYamlModalOpen(true) },
    {
      id: 'theme',
      label: theme === 'dark' ? 'Passer en thème clair' : 'Passer en thème sombre',
      run: () => handleThemeChange(theme === 'dark' ? 'light' : 'dark'),
    },
  ];

  const currentGuest =
    route.name === 'guest'
      ? pveOverview?.resources.find((r) => r.vmid === route.vmid && r.type === route.type)
      : undefined;
  const crumbs: Crumb[] =
    route.name === 'guest'
      ? [
          { label: 'Invités', href: routeHref({ name: 'guests' }) },
          { label: currentGuest?.name ?? `${route.type === 'lxc' ? 'LXC' : 'VM'} ${route.vmid}` },
        ]
      : [{ label: PAGE_TITLES[route.name] }];

  const pageShell = (title: string, subtitle: string, content: ReactNode, action?: ReactNode) => (
    <div className="mx-auto flex w-full max-w-[1240px] flex-col gap-5 px-4 pb-14 pt-6 sm:px-8 sm:pt-7">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight">{title}</h2>
          <p className="text-sm text-muted">{subtitle}</p>
        </div>
        {action}
      </div>
      {content}
    </div>
  );

  const renderServicesPage = () =>
    pageShell(
      'Services',
      `${allServices.filter((s) => s.online).length} sur ${allServices.length} en ligne · HTTP, TCP, ICMP, JSON et webhooks`,
      <div className="space-y-6">
        <label className="relative block max-w-sm">
          <span className="sr-only">Filtrer les services</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filtrer par nom, catégorie…"
            className="liquid-input pl-9"
          />
        </label>
        {filteredCategories.length === 0 && disabledCustomServices.length === 0 && (
          <div className="card px-6 py-10 text-center text-sm text-muted">
            {search ? 'Aucun service ne correspond au filtre.' : 'Aucun service configuré pour le moment.'}
          </div>
        )}
        {filteredCategories.map((category) => (
          <section key={category.name} className="space-y-3">
            <div className="flex items-baseline justify-between">
              <h3 className="text-sm font-semibold">{category.name}</h3>
              <span className="text-xs text-muted">
                {category.services.filter((s) => s.online).length} / {category.services.length} en ligne
              </span>
            </div>
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-3">
              {category.services.map((service, svcIndex) => {
                const customSvc = customServiceMap.get(service.id);
                const customIdx = customSvc
                  ? orderedCustomServices.findIndex((c) => c.id === customSvc.id)
                  : -1;
                return (
                  <ServiceCard
                    key={service.id}
                    service={service}
                    widgets={widgets}
                    customService={customSvc}
                    categoryName={category.name}
                    canMoveUp={customSvc ? customIdx > 0 : svcIndex > 0}
                    canMoveDown={
                      customSvc
                        ? customIdx >= 0 && customIdx < orderedCustomServices.length - 1
                        : svcIndex < category.services.length - 1
                    }
                    onEditService={(target, catName) =>
                      setCategoryServiceModalState({ open: true, service: target, categoryName: catName })
                    }
                    onMoveService={handleMoveCategoryService}
                    onEditCustom={(target) => setCustomServiceModalState({ open: true, service: target })}
                    onDeleteCustom={handleDeleteCustomService}
                    onMoveCustom={handleMoveCustomService}
                    onTestCustom={handleTestCustomService}
                    guests={pveOverview?.resources ?? []}
                    onGuestAction={(guest, action) => setPendingAction({ resource: guest, action })}
                  />
                );
              })}
            </div>
          </section>
        ))}
        {disabledCustomServices.length > 0 && (
          <section className="space-y-3">
            <div className="flex items-baseline justify-between">
              <h3 className="text-sm font-semibold text-muted">Services personnalisés désactivés</h3>
              <span className="text-xs text-muted">{disabledCustomServices.length} en pause</span>
            </div>
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-3">
              {disabledCustomServices.map((customSvc) => {
                const customIdx = orderedCustomServices.findIndex((c) => c.id === customSvc.id);
                return (
                  <ServiceCard
                    key={customSvc.id}
                    service={customSvc}
                    widgets={widgets}
                    customService={customSvc}
                    canMoveUp={customIdx > 0}
                    canMoveDown={customIdx >= 0 && customIdx < orderedCustomServices.length - 1}
                    onEditCustom={(target) => setCustomServiceModalState({ open: true, service: target })}
                    onDeleteCustom={handleDeleteCustomService}
                    onMoveCustom={handleMoveCustomService}
                    onTestCustom={handleTestCustomService}
                    guests={pveOverview?.resources ?? []}
                    onGuestAction={(guest, action) => setPendingAction({ resource: guest, action })}
                  />
                );
              })}
            </div>
          </section>
        )}
      </div>,
      <button
        type="button"
        onClick={() => setCustomServiceModalState({ open: true, service: null })}
        className="btn-primary"
      >
        <Plus className="h-4 w-4" />
        Ajouter un service
      </button>
    );

  const renderPage = () => {
    switch (route.name) {
      case 'home':
        return (
          <HomePage
            overview={pveOverview}
            categories={categories}
            incidents={incidentsData}
            ops={opsOverview}
            updates={updatesOverview}
            selectedNode={selectedPveNode}
            lastUpdated={lastUpdated}
            onAcknowledge={handleAcknowledgeIncident}
          />
        );
      case 'guests':
        return (
          <GuestsPage
            overview={pveOverview}
            selectedNode={selectedPveNode}
            onSelectNode={(nextNode) => void handleSelectPveNode(nextNode)}
            onRequestAction={(resource, action) => setPendingAction({ resource, action })}
          />
        );
      case 'guest':
        return (
          <GuestDetailPage
            key={`${route.node}-${route.type}-${route.vmid}`}
            node={route.node}
            type={route.type}
            vmid={route.vmid}
            overview={pveOverview}
            categories={categories}
            refreshSignal={guestRefreshSignal}
            onRequestAction={(resource, action) => setPendingAction({ resource, action })}
            onToast={setToast}
          />
        );
      case 'storage':
        return pageShell(
          'Stockage',
          'Pool MergerFS, disques physiques et santé SMART',
          <StorageSection overview={pveOverview} search="" />
        );
      case 'services':
        return renderServicesPage();
      case 'media':
        return pageShell(
          'Médias & opérations',
          'Demandes Jellyseerr, torrents, bibliothèques et tâches Proxmox',
          <OperationsSection
            ops={opsOverview}
            incidentsData={incidentsData}
            search=""
            onRefreshOps={fetchOpsOnly}
            onRefreshIncidents={fetchIncidentsOnly}
            onToast={setToast}
          />
        );
      case 'alerts':
        return pageShell(
          'Alertes',
          activeIncidentsCount > 0
            ? `${activeIncidentsCount} incident${activeIncidentsCount > 1 ? 's' : ''} en cours`
            : 'Aucun incident en cours',
          <IncidentsSection
            incidentsData={incidentsData}
            search=""
            onRefresh={fetchIncidentsOnly}
            onToast={setToast}
          />,
          <button type="button" className="btn" onClick={() => setNotificationsModalOpen(true)}>
            Canaux de notification
          </button>
        );
      case 'updates':
        return pageShell(
          'Mises à jour',
          availableUpdatesCount > 0
            ? `${availableUpdatesCount} mise${availableUpdatesCount > 1 ? 's' : ''} à jour disponible${availableUpdatesCount > 1 ? 's' : ''}`
            : 'PVE Center, nœuds, conteneurs, VM et stacks Docker',
          <UpdatesSection
            overview={updatesOverview}
            onRefreshUpdates={fetchUpdatesOnly}
            onToast={setToast}
            desktopUpdateSlot={desktopUpdateSlot}
          />
        );
      case 'users':
        return pageShell(
          'Utilisateurs',
          'Comptes Jellyfin et Jellyseerr synchronisés',
          <UsersSection
            overview={usersOverview}
            search=""
            onRefreshUsers={fetchUsersOnly}
            onToast={setToast}
          />
        );
      default:
        return null;
    }
  };

  return (
    <div className="flex min-h-screen bg-canvas text-fg">
      <Sidebar
        route={route}
        groups={navGroups}
        serverName={serverName}
        serverMeta={serverMeta}
        serverOnline={Boolean(pveOverview?.online) || demoActive}
        demoActive={demoActive}
        userLabel={user?.name || user?.login || (demoActive ? 'Démo' : 'Invité')}
        userMeta={demoActive ? 'Mode Démo' : user ? `${user.role ?? 'admin'} · ${AUTH_MODE_LABELS[user.auth_mode] ?? user.auth_mode}` : 'Non connecté'}
        needsSetup={needsSetup}
        onOpenServerConfig={() => setServerModalOpen(true)}
        settings={renderSettings()}
      />

      <div className="flex min-w-0 flex-1 flex-col pb-safe-nav md:pb-0">
        <TopBar
          crumbs={crumbs}
          realtimeStatus={realtimeStatus}
          isRefreshing={isRefreshing}
          activeIncidents={activeIncidentsCount}
          onRefresh={() => void fetchAllData()}
          onOpenPalette={() => setPaletteOpen(true)}
        />

        {needsSetup && (
          <div className="border-b border-warn/40 bg-warn/10 px-4 py-2.5 sm:px-8">
            <div className="mx-auto flex max-w-[1240px] flex-wrap items-center gap-3 text-[13px] text-warn-fg">
              <TriangleAlert className="h-4 w-4" />
              <span className="flex-1">La configuration de ce serveur est incomplète.</span>
              <button type="button" className="btn" onClick={() => setSetupModalOpen(true)}>
                Lancer l’assistant
              </button>
            </div>
          </div>
        )}

        <main className="flex-1">{renderPage()}</main>
      </div>

      <MobileNav
        route={route}
        activeIncidents={activeIncidentsCount}
        moreOpen={moreOpen}
        onToggleMore={setMoreOpen}
        groups={navGroups}
        settings={renderSettings(() => setMoreOpen(false))}
      />

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        groups={navGroups}
        guests={pveOverview?.resources ?? []}
        services={allServices}
        actions={paletteActions}
      />

      {pendingAction && (
        <ConfirmModal
          resource={pendingAction.resource}
          action={pendingAction.action}
          busy={actionBusy}
          onCancel={() => setPendingAction(null)}
          onConfirm={handleConfirmAction}
        />
      )}

      <AuthLoginModal
        open={authModalOpen}
        serverName={onboardingStatus?.server_name || 'PVE Command Center'}
        pinConfigured={onboardingStatus?.pin_configured ?? true}
        onAuthenticated={() => {
          setAuthModalOpen(false);
          hasLoadedOnceRef.current = false;
          void fetchAllData();
          realtimeClient.reconnect();
        }}
        onOpenServerConfig={() => {
          setAuthModalOpen(false);
          setServerModalOpen(true);
        }}
      />

      <ServerConfigModal
        open={serverModalOpen}
        initialMessage={serverModalHint}
        onClose={() => setServerModalOpen(false)}
        onApplied={() => {
          setServerModalOpen(false);
          setAuthModalOpen(false);
          setAuthError(null);
          setSelectedPveNode('');
          selectedPveNodeRef.current = '';
          hasLoadedOnceRef.current = false;
          autoPromptedOnboardingRef.current = false;
          void fetchAllData();
          realtimeClient.reconnect();
        }}
      />

      <OnboardingModal
        open={onboardingModalOpen}
        onClose={() => setOnboardingModalOpen(false)}
        onCompleted={(message) => {
          setOnboardingModalOpen(false);
          setToast({ type: 'success', message });
          void fetchAllData();
          realtimeClient.reconnect();
        }}
      />

      <SetupWizardModal
        open={setupModalOpen}
        initialStatus={setupStatus}
        theme={theme}
        onThemeChange={handleThemeChange}
        onOpenNotifications={() => setNotificationsModalOpen(true)}
        onOpenYamlEditor={() => setYamlModalOpen(true)}
        onOpenServerConfig={() => setServerModalOpen(true)}
        onOpenOnboarding={() => setOnboardingModalOpen(true)}
        onClose={() => setSetupModalOpen(false)}
        onApplied={(message) => {
          setSetupModalOpen(false);
          setToast({
            type: 'success',
            message: message || 'Configuration enregistrée et appliquée à chaud.',
          });
          void fetchAllData();
        }}
      />

      <CustomServiceModal
        open={customServiceModalState.open}
        service={customServiceModalState.service}
        existingCategories={existingCategoryNames}
        guests={pveOverview?.resources ?? []}
        onClose={() => setCustomServiceModalState({ open: false, service: null })}
        onSaved={(message) => {
          setCustomServiceModalState({ open: false, service: null });
          setToast({ type: 'success', message });
          void fetchServicesOnly();
          void fetchIncidentsOnly();
        }}
      />

      <CategoryServiceModal
        open={categoryServiceModalState.open}
        service={categoryServiceModalState.service}
        categoryName={categoryServiceModalState.categoryName}
        existingCategories={existingCategoryNames}
        guests={pveOverview?.resources ?? []}
        onClose={() =>
          setCategoryServiceModalState({ open: false, service: null, categoryName: '' })
        }
        onSaved={(message) => {
          setCategoryServiceModalState({ open: false, service: null, categoryName: '' });
          setToast({ type: 'success', message });
          void fetchServicesOnly();
          void fetchIncidentsOnly();
        }}
      />

      <YamlConfigEditorModal
        open={yamlModalOpen}
        onClose={() => setYamlModalOpen(false)}
        onSaved={(message) => {
          setYamlModalOpen(false);
          setToast({ type: 'success', message });
          void fetchAllData();
        }}
      />

      <NotificationsModal
        open={notificationsModalOpen}
        onClose={() => setNotificationsModalOpen(false)}
        onToast={setToast}
        onUpdated={() => void fetchAllData()}
      />

      {toast && (
        <div
          role="status"
          className="fixed bottom-24 left-4 right-4 z-[80] flex items-center gap-2.5 rounded-xl border border-line bg-surface px-4 py-3 text-sm text-fg shadow-pop sm:left-auto sm:right-5 sm:max-w-md md:bottom-5"
        >
          {toast.type === 'success' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-ok-fg" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0 text-crit-fg" />
          )}
          <span className="min-w-0 flex-1">{toast.message}</span>
        </div>
      )}
    </div>
  );
}

export default App;
