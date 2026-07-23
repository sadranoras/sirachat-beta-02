/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        tg: {
          bg: '#17212b',
          panel: '#1c2733',
          hover: '#202b3a',
          active: '#2b5278',
          border: '#0e1621',
          blue: '#3a8eff',
          green: '#4fcf6d',
          text: '#ffffff',
          sub: '#7d8e9e',
          danger: '#e53935',
        },
      },
      fontFamily: { sans: ['Vazirmatn', 'system-ui', 'sans-serif'] },
    },
  },
  plugins: [],
}
