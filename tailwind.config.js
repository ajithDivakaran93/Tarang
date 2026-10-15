/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        primary: 'rgb(var(--color-primary) / <alpha-value>)',
        'primary-hover': 'rgb(var(--color-primary-hover) / <alpha-value>)',
        'primary-active': 'rgb(var(--color-primary-active) / <alpha-value>)',
        accent: 'rgb(var(--color-accent) / <alpha-value>)',
        action: 'rgb(var(--color-action) / <alpha-value>)',
        'action-hover': 'rgb(var(--color-action-hover) / <alpha-value>)',
        'public-deep': 'rgb(var(--color-public-deep) / <alpha-value>)',
        'public-purple': 'rgb(var(--color-public-purple) / <alpha-value>)',
        'festival-cyan': 'rgb(var(--color-festival-cyan) / <alpha-value>)',
        lavender: 'rgb(var(--color-lavender) / <alpha-value>)',
        background: 'rgb(var(--color-background) / <alpha-value>)',
        surface: 'rgb(var(--color-surface) / <alpha-value>)',
        'surface-elevated': 'rgb(var(--color-surface-elevated) / <alpha-value>)',
        'text-primary': 'rgb(var(--color-text-primary) / <alpha-value>)',
        'text-secondary': 'rgb(var(--color-text-secondary) / <alpha-value>)',
        'text-on-primary': 'rgb(var(--color-text-on-primary) / <alpha-value>)',
        border: 'rgb(var(--color-border) / <alpha-value>)',
        success: 'rgb(var(--color-success) / <alpha-value>)',
        warning: 'rgb(var(--color-warning) / <alpha-value>)',
        error: 'rgb(var(--color-error) / <alpha-value>)',
        info: 'rgb(var(--color-info) / <alpha-value>)',
        'focus-ring': 'rgb(var(--color-focus-ring) / <alpha-value>)',
      },
      boxShadow: {
        panel: '0 24px 70px -42px rgba(41, 6, 75, 0.42)',
        lift: '0 16px 34px -22px rgba(41, 6, 75, 0.42)',
        festival: '0 32px 90px -45px rgba(12, 0, 24, 0.8)',
      },
      borderRadius: {
        panel: '1.25rem',
      },
    },
  },
  plugins: [],
}
