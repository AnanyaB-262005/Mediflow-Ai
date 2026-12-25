/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', '"Plus Jakarta Sans"', 'system-ui', '-apple-system', 'sans-serif'],
        display: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', '-apple-system', 'sans-serif'],
      },
      colors: {
        canvas: '#F7FAFA',
        ink: {
          DEFAULT: '#172B3A',
          muted: '#64748B',
        },
        brand: {
          DEFAULT: '#0D9488',
          hover: '#0F766E',
          dark: '#115E59',
          soft: '#CCFBF1',
          tint: '#F0FDFA',
        },
        intel: {
          DEFAULT: '#6366F1',
          hover: '#4F46E5',
          light: '#E0E7FF',
          soft: '#EEF2FF',
        }
      },
      boxShadow: {
        card: '0 1px 2px 0 rgba(23, 43, 58, 0.04)',
      }
    },
  },
  plugins: [],
}
