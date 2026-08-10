/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        background: {
          DEFAULT: '#08090D',
          elevated: '#0D1017',
          panel: '#121722',
        },
        border: {
          DEFAULT: '#202632',
          strong: '#2A3142',
        },
        accent: {
          DEFAULT: '#00D4FF',
          muted: '#00D4FF40',
          subtle: '#00D4FF10',
        },
        text: {
          primary: '#E8ECF4',
          secondary: '#8B95A8',
          muted: '#5A6478',
        },
        status: {
          success: '#00E676',
          warning: '#FFB300',
          error: '#FF453A',
          info: '#00D4FF',
        }
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['JetBrains Mono', 'Fira Code', 'Monaco', 'monospace'],
      },
      fontSize: {
        'display': ['4.5rem', { lineHeight: '1.1', letterSpacing: '-0.02em' }],
        'h1': ['3rem', { lineHeight: '1.2', letterSpacing: '-0.01em' }],
        'h2': ['2.25rem', { lineHeight: '1.25' }],
        'h3': ['1.5rem', { lineHeight: '1.3' }],
        'h4': ['1.25rem', { lineHeight: '1.35' }],
        'body-lg': ['1.125rem', { lineHeight: '1.6' }],
        'body': ['1rem', { lineHeight: '1.6' }],
        'body-sm': ['0.875rem', { lineHeight: '1.5' }],
        'caption': ['0.75rem', { lineHeight: '1.5' }],
        'code': ['0.8125rem', { lineHeight: '1.55' }],
      },
      spacing: {
        'space-1': '4px',
        'space-2': '8px',
        'space-3': '12px',
        'space-4': '16px',
        'space-5': '20px',
        'space-6': '24px',
        'space-8': '32px',
        'space-10': '40px',
        'space-12': '48px',
        'space-16': '64px',
        'space-20': '80px',
        'space-24': '96px',
      },
      borderRadius: {
        'sm': '4px',
        'DEFAULT': '6px',
        'md': '8px',
        'lg': '10px',
        'xl': '12px',
      },
      boxShadow: {
        'panel': '0 4px 24px -4px rgba(0, 0, 0, 0.4), 0 0 0 1px rgba(32, 38, 50, 0.5)',
        'panel-hover': '0 8px 32px -8px rgba(0, 0, 0, 0.5), 0 0 0 1px rgba(0, 212, 255, 0.15)',
        'glow': '0 0 24px -4px rgba(0, 212, 255, 0.3)',
        'glow-strong': '0 0 40px -8px rgba(0, 212, 255, 0.4)',
        'inner-glow': 'inset 0 0 24px -4px rgba(0, 212, 255, 0.08)',
      },
      backgroundImage: {
        'grid-pattern': "url(\"data:image/svg+xml,%3Csvg width='60' height='60' viewBox='0 0 60 60' xmlns='http://www.w3.org/2000/svg'%3E%3Cg fill='none' fill-rule='evenodd'%3E%3Cpath d='M0 0h60v60H0V0z' fill='%230D1017'/%3E%3Cpath d='M0 0h1v60H0V0zm59 0h1v60H59V0zM0 0h60v1H0V0zm0 59h60v1H0V59z' fill='%23202632' fill-opacity='0.15'/%3E%3C/g%3E%3C/svg%3E\")",
        'grid-pattern-fine': "url(\"data:image/svg+xml,%3Csvg width='30' height='30' viewBox='0 0 30 30' xmlns='http://www.w3.org/2000/svg'%3E%3Cg fill='none' fill-rule='evenodd'%3E%3Cpath d='M0 0h30v30H0V0z' fill='%230D1017'/%3E%3Cpath d='M0 0h1v30H0V0zm29 0h1v30H29V0zM0 0h30v1H0V0zm0 29h30v1H0V29z' fill='%23202632' fill-opacity='0.08'/%3E%3C/g%3E%3C/svg%3E\")",
        'radial-glow': 'radial-gradient(ellipse at center, rgba(0, 212, 255, 0.08) 0%, transparent 70%)',
      },
      animation: {
        'fade-in': 'fadeIn 0.3s ease-out',
        'fade-in-slow': 'fadeIn 0.5s ease-out',
        'slide-up': 'slideUp 0.3s ease-out',
        'slide-down': 'slideDown 0.3s ease-out',
        'slide-in-right': 'slideInRight 0.3s ease-out',
        'slide-in-left': 'slideInLeft 0.3s ease-out',
        'scale-in': 'scaleIn 0.2s ease-out',
        'pulse-glow': 'pulseGlow 2s ease-in-out infinite',
        'flow': 'flow 3s linear infinite',
        'count-up': 'countUp 0.8s ease-out forwards',
        'draw': 'draw 1.5s ease-in-out forwards',
        'float': 'float 6s ease-in-out infinite',
      },
      keyframes: {
        fadeIn: {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        slideUp: {
          '0%': { opacity: '0', transform: 'translateY(8px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        slideDown: {
          '0%': { opacity: '0', transform: 'translateY(-8px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        slideInRight: {
          '0%': { opacity: '0', transform: 'translateX(12px)' },
          '100%': { opacity: '1', transform: 'translateX(0)' },
        },
        slideInLeft: {
          '0%': { opacity: '0', transform: 'translateX(-12px)' },
          '100%': { opacity: '1', transform: 'translateX(0)' },
        },
        scaleIn: {
          '0%': { opacity: '0', transform: 'scale(0.95)' },
          '100%': { opacity: '1', transform: 'scale(1)' },
        },
        pulseGlow: {
          '0%, 100%': { boxShadow: '0 0 24px -4px rgba(0, 212, 255, 0.2)' },
          '50%': { boxShadow: '0 0 40px -4px rgba(0, 212, 255, 0.4)' },
        },
        flow: {
          '0%': { strokeDashoffset: '0' },
          '100%': { strokeDashoffset: '20' },
        },
        countUp: {
          '0%': { opacity: '0', transform: 'translateY(4px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        draw: {
          '0%': { strokeDashoffset: '1000' },
          '100%': { strokeDashoffset: '0' },
        },
        float: {
          '0%, 100%': { transform: 'translateY(0)' },
          '50%': { transform: 'translateY(-8px)' },
        },
      },
      transitionDuration: {
        'fast': '120ms',
        'normal': '200ms',
        'slow': '300ms',
      },
      transitionTimingFunction: {
        'ease-out-quart': 'cubic-bezier(0.25, 1, 0.5, 1)',
        'ease-spring': 'cubic-bezier(0.34, 1.56, 0.64, 1)',
      },
      zIndex: {
        'dropdown': '100',
        'modal': '200',
        'toast': '300',
        'command-palette': '400',
        'tooltip': '500',
      },
    },
  },
  plugins: [],
}