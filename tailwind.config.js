/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        paper: '#faf9f6',
        forest: {
          50: '#f2f7f4',
          100: '#e1ede6',
          200: '#c5dcd0',
          300: '#9cc3b1',
          400: '#6ea38d',
          500: '#4c8670',
          600: '#396b58',
          700: '#2f5547',
          800: '#28453b',
          900: '#1b332b',
          950: '#0e1d18',
        },
        emerald: {
          450: '#10b981',
          550: '#059669',
        },
        warm: {
          50: '#faf9f6',
          100: '#f5f3ee',
          200: '#eae6de',
          300: '#dad3c5',
          400: '#c2b7a3',
          500: '#a79881',
          600: '#8c7d67',
          700: '#6f6250',
          800: '#5c5144',
          900: '#4c4339',
        },
        // Accent: a fresh lime used sparingly (active nav, highlights, hero CTA).
        // Always paired with forest-950 text: lime-300 on forest-950 is ~14:1 contrast.
        lime: {
          50: '#f8fde8',
          100: '#effbcd',
          200: '#e0f69f',
          300: '#cdee66',
          400: '#b9e33a',
          500: '#9cc91c',
          600: '#7aa012',
          700: '#5c7a12'
        },
        urgency: {
          soft: '#ffedd5',
          amber: '#f97316',
          deep: '#c2410c'
        }
      },
      fontFamily: {
        sans: ['Plus Jakarta Sans', 'Inter', 'system-ui', '-apple-system', 'sans-serif'],
        display: ['Outfit', 'Plus Jakarta Sans', 'sans-serif']
      },
      keyframes: {
        float: {
          '0%, 100%': { transform: 'translateY(0)' },
          '50%': { transform: 'translateY(-6px)' }
        }
      },
      animation: {
        float: 'float 6s ease-in-out infinite'
      },
      boxShadow: {
        glow: '0 10px 30px -10px rgba(156, 201, 28, 0.55)',
        card: '0 1px 2px rgba(14, 29, 24, 0.04), 0 1px 3px rgba(14, 29, 24, 0.03)',
        raised: '0 4px 12px -2px rgba(14, 29, 24, 0.08), 0 2px 4px rgba(14, 29, 24, 0.04)',
        overlay: '0 24px 48px -12px rgba(14, 29, 24, 0.25)',
        // legacy names kept so nothing renders unstyled
        soft: '0 2px 10px -2px rgba(14, 29, 24, 0.05), 0 10px 20px -5px rgba(14, 29, 24, 0.04)',
        premium: '0 4px 20px -2px rgba(14, 29, 24, 0.08), 0 12px 32px -4px rgba(14, 29, 24, 0.06)',
        elevated: '0 20px 40px -15px rgba(14, 29, 24, 0.12)'
      }
    },
  },
  plugins: [],
}

