import { useState, type ReactNode } from 'react';
import {
  BellRing,
  FileCode2,
  LogOut,
  Monitor,
  Moon,
  Pause,
  Play,
  Rocket,
  Server,
  Sun,
  Wand2,
} from 'lucide-react';
import {
  ACCENT_PRESETS,
  applyAccentPreset,
  getAccentPreset,
  type AccentPreset,
  type ThemePreference,
} from '../../lib/theme';

export interface SettingsActions {
  onOpenSetupWizard: () => void;
  onOpenOnboarding: () => void;
  onOpenNotifications: () => void;
  onOpenYamlEditor: () => void;
  onOpenServerConfig: () => void;
  onSignOut?: () => void;
}

interface SettingsPanelProps extends SettingsActions {
  theme: ThemePreference;
  onThemeChange: (theme: ThemePreference) => void;
  autoRefresh: boolean;
  onToggleAutoRefresh: () => void;
  needsSetup: boolean;
  onAction?: () => void;
  extra?: ReactNode;
}

const THEMES: Array<{ id: ThemePreference; label: string; icon: typeof Sun }> = [
  { id: 'system', label: 'Système', icon: Monitor },
  { id: 'light', label: 'Clair', icon: Sun },
  { id: 'dark', label: 'Sombre', icon: Moon },
];

function MenuButton({ icon: Icon, label, hint, onClick, tone }: {
  icon: typeof Sun;
  label: string;
  hint?: string;
  onClick: () => void;
  tone?: 'warn' | 'crit';
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left text-[13px] text-fg transition hover:bg-surface-2"
    >
      <Icon className={`h-4 w-4 shrink-0 ${tone === 'warn' ? 'text-warn-fg' : tone === 'crit' ? 'text-crit-fg' : 'text-muted'}`} />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="font-medium">{label}</span>
        {hint && <span className="text-xs text-muted">{hint}</span>}
      </span>
    </button>
  );
}

/** Contenu des réglages : utilisé dans la popover desktop et dans la feuille « Plus » mobile. */
export function SettingsPanel({
  theme,
  onThemeChange,
  autoRefresh,
  onToggleAutoRefresh,
  needsSetup,
  onAction,
  extra,
  ...actions
}: SettingsPanelProps) {
  const [accent, setAccent] = useState<AccentPreset>(() => getAccentPreset());
  const run = (fn: () => void) => () => {
    onAction?.();
    fn();
  };

  return (
    <div className="space-y-3">
      <div className="space-y-0.5">
        <MenuButton
          icon={Wand2}
          label="Assistant de configuration"
          hint={needsSetup ? 'Configuration incomplète' : 'Proxmox, intégrations, stockage'}
          tone={needsSetup ? 'warn' : undefined}
          onClick={run(actions.onOpenSetupWizard)}
        />
        <MenuButton icon={Rocket} label="Onboarding & jeton API" hint="Scan LAN, PIN, appairage" onClick={run(actions.onOpenOnboarding)} />
        <MenuButton icon={BellRing} label="Notifications & QR" hint="Discord, Telegram, webhooks, APNs" onClick={run(actions.onOpenNotifications)} />
        <MenuButton icon={FileCode2} label="Éditeur YAML" hint="config.yaml avancé" onClick={run(actions.onOpenYamlEditor)} />
        <MenuButton icon={Server} label="Serveur & Mode Démo" hint="URL, authentification" onClick={run(actions.onOpenServerConfig)} />
      </div>

      <div className="space-y-2 border-t border-line pt-3">
        <span className="px-2.5 text-xs font-medium text-muted">Apparence</span>
        <div role="group" aria-label="Thème" className="mx-2.5 grid grid-cols-3 gap-0.5 rounded-lg border border-line bg-canvas p-0.5">
          {THEMES.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              aria-pressed={theme === id}
              onClick={() => onThemeChange(id)}
              className={`inline-flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium transition ${
                theme === id ? 'bg-surface-2 text-fg' : 'text-muted hover:text-fg'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-2 px-2.5" role="group" aria-label="Couleur d’accent">
          {ACCENT_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              title={preset.label}
              aria-label={`Accent ${preset.label}`}
              aria-pressed={accent === preset.id}
              onClick={() => {
                applyAccentPreset(preset.id);
                setAccent(preset.id);
              }}
              className={`h-6 w-6 rounded-full border-2 transition ${accent === preset.id ? 'border-fg' : 'border-transparent'}`}
              style={{ backgroundColor: preset.swatchHex }}
            />
          ))}
        </div>
      </div>

      <div className="space-y-0.5 border-t border-line pt-3">
        <MenuButton
          icon={autoRefresh ? Pause : Play}
          label={autoRefresh ? 'Suspendre l’actualisation' : 'Reprendre l’actualisation'}
          hint="Rafraîchissement automatique toutes les 5 s"
          onClick={onToggleAutoRefresh}
        />
        {extra}
        {actions.onSignOut && (
          <MenuButton icon={LogOut} label="Se déconnecter" hint="Efface le jeton local" tone="crit" onClick={run(actions.onSignOut)} />
        )}
      </div>
    </div>
  );
}
