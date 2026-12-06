/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      colors: {
        brand: {
          50: '#ecfdf4', 100: '#d1fae3', 200: '#a7f3cb', 300: '#6ee7ac', 400: '#34d388',
          500: '#10b96d', 600: '#059657', 700: '#047848', 800: '#065f3b', 900: '#064e32', 950: '#022c1c',
        },
        accent: { 50: '#fffaeb', 100: '#fef0c7', 300: '#fcd34d', 400: '#fbbf24', 500: '#f59e0b', 600: '#d97706' },
        ink: '#0b1f17',
      },
      boxShadow: {
        card: '0 1px 2px rgb(11 31 23 / .04), 0 4px 16px rgb(11 31 23 / .06)',
        lift: '0 12px 40px rgb(11 31 23 / .14)',
      },
      keyframes: {
        'fade-up': { from: { opacity: 0, transform: 'translateY(10px)' }, to: { opacity: 1, transform: 'none' } },
      },
      animation: { 'fade-up': 'fade-up .4s ease both' },
    },
  },
  plugins: [],
};
