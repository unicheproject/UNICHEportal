import type { Config } from 'tailwindcss'

// shadcn-vue token theme mapped onto UNICHE-styleguide_v2. Colours are RGB channel variables
// (src/assets/globals.css) so opacity modifiers such as `bg-primary/10` work.
const channel = (name: string) => `rgb(var(--${name}) / <alpha-value>)`

export default {
  darkMode: ['class'],
  content: ['./index.html', './src/**/*.{ts,tsx,vue}'],
  theme: {
    container: {
      center: true,
      padding: { DEFAULT: '1rem', sm: '1.5rem', lg: '3rem' },
      screens: { '2xl': '1180px' },
    },
    extend: {
      fontFamily: {
        sans: ['Montserrat', 'helvetica', 'arial', 'sans-serif'],
        // Small tracked labels (status badges), as the public site's subheadings.
        mono: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'Consolas', 'monospace'],
      },
      colors: {
        border: channel('border'),
        input: channel('input'),
        ring: channel('ring'),
        background: channel('background'),
        foreground: channel('foreground'),
        body: channel('body'),
        lila: channel('lila'),
        pink: channel('pink'),
        success: channel('success'),
        warning: channel('warning'),
        info: channel('info'),
        primary: {
          DEFAULT: channel('primary'),
          hover: channel('primary-hover'),
          foreground: channel('primary-foreground'),
        },
        secondary: {
          DEFAULT: channel('secondary'),
          foreground: channel('secondary-foreground'),
        },
        muted: {
          DEFAULT: channel('muted'),
          foreground: channel('muted-foreground'),
        },
        destructive: {
          DEFAULT: channel('destructive'),
          foreground: channel('destructive-foreground'),
        },
        card: {
          DEFAULT: channel('card'),
          foreground: channel('card-foreground'),
        },
      },
      // Square throughout, like the public site. `rounded-full` stays for avatars and dots.
      borderRadius: {
        DEFAULT: '0px',
        sm: '0px',
        md: '0px',
        lg: '0px',
        xl: '0px',
      },
      boxShadow: {
        xs: '0 1px 3px rgba(0, 0, 0, 0.06)',
        sm: '0 2px 8px rgba(0, 0, 0, 0.08)',
        md: '0 6px 20px rgba(0, 0, 0, 0.1)',
        lg: '0 16px 40px rgba(0, 0, 0, 0.12)',
        focus: '0 0 0 3px rgba(176, 95, 214, 0.18)',
        'focus-error': '0 0 0 3px rgba(192, 24, 94, 0.09)',
      },
      fontSize: {
        '2xs': ['11px', { lineHeight: '1.4' }],
      },
    },
  },
} satisfies Config
