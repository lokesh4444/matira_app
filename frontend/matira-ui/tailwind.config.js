/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
      },
      colors: {
        forest: {
          950: '#0a1a10',
          900: '#111c17',
          800: '#1a2e22',
          700: '#1e3a28',
          600: '#2d6a4f',
          500: '#40916c',
          400: '#52b788',
          300: '#74c69d',
          200: '#b7e4c7',
          100: '#d8f3dc',
          50:  '#f0fdf4',
        },
        warm: {
          50:  '#fffdf9',
          100: '#fdf8f0',
          200: '#f5ede0',
          300: '#ece0d0',
          400: '#d6c8b4',
          500: '#b8a898',
          600: '#9a8878',
          700: '#7a6858',
          800: '#5a4838',
          900: '#3a2818',
        }
      },
      animation: {
        'fade-in': 'fadeIn 0.2s ease-out',
        'slide-up': 'slideUp 0.25s ease-out',
      },
      keyframes: {
        fadeIn: { from: { opacity: 0 }, to: { opacity: 1 } },
        slideUp: { from: { opacity: 0, transform: 'translateY(8px)' }, to: { opacity: 1, transform: 'translateY(0)' } },
      }
    }
  },
  plugins: []
}
