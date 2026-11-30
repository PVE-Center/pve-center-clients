import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { ensureSecureStorageReady, installApiInterceptor, setDemoMode } from './lib/apiClient';
import { applyThemePreference, getThemePreference } from './lib/theme';
import './index.css';

// Liens directs vers la démo (site web, captures) : ?demo=1 et ?theme=light|dark
const launchParams = new URLSearchParams(window.location.search);
if (launchParams.get('demo') === '1') setDemoMode(true);
const launchTheme = launchParams.get('theme');
if (launchTheme === 'light' || launchTheme === 'dark') {
  window.localStorage.setItem('pve_panel_theme', launchTheme);
}

installApiInterceptor();
applyThemePreference(getThemePreference());

void ensureSecureStorageReady().finally(() => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>
  );
});
