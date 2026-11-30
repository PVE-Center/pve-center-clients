/** @type {import('tailwindcss').Config} */
const token = (name) => `rgb(var(--c-${name}) / <alpha-value>)`;

export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        // Accent personnalisable (préréglages dans src/lib/theme.ts). `cyan-*` reste un alias
        // historique utilisé par les anciens composants.
        cyan: {
          50: 'rgb(var(--tw-accent-50) / <alpha-value>)',
          100: 'rgb(var(--tw-accent-100) / <alpha-value>)',
          200: 'rgb(var(--tw-accent-200) / <alpha-value>)',
          300: 'rgb(var(--tw-accent-300) / <alpha-value>)',
          400: 'rgb(var(--tw-accent-400) / <alpha-value>)',
          500: 'rgb(var(--tw-accent-500) / <alpha-value>)',
          600: 'rgb(var(--tw-accent-600) / <alpha-value>)',
          700: 'rgb(var(--tw-accent-700) / <alpha-value>)',
          800: 'rgb(var(--tw-accent-800) / <alpha-value>)',
          900: 'rgb(var(--tw-accent-900) / <alpha-value>)',
          950: 'rgb(var(--tw-accent-950) / <alpha-value>)',
        },
        accent: 'rgb(var(--tw-accent-500) / <alpha-value>)',
        // Jetons sémantiques de la direction « Console sobre » (voir src/index.css)
        canvas: token('bg'),
        sidebar: token('side'),
        surface: token('surface'),
        'surface-2': token('surface-2'),
        line: token('border'),
        fg: token('text'),
        muted: token('muted'),
        ok: token('ok'),
        'ok-fg': token('ok-fg'),
        warn: token('warn'),
        'warn-fg': token('warn-fg'),
        crit: token('crit'),
        'crit-fg': token('crit-fg'),
      },
      fontFamily: {
        sans: [
          'Geist',
          'Inter',
          '-apple-system',
          'BlinkMacSystemFont',
          '"Segoe UI"',
          'Roboto',
          'system-ui',
          'sans-serif',
        ],
        mono: [
          '"Geist Mono"',
          '"SF Mono"',
          'ui-monospace',
          '"JetBrains Mono"',
          'Menlo',
          'Consolas',
          'monospace',
        ],
      },
      boxShadow: {
        glass: '0 1px 2px rgba(15, 23, 42, 0.06)',
        'glass-dark': '0 1px 2px rgba(0, 0, 0, 0.4)',
        pop: '0 12px 32px -8px rgba(0, 0, 0, 0.35)',
      },
    },
  },
  plugins: [],
};
