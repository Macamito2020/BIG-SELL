/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Manrope"', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
      },
      colors: {
        brand: {
          DEFAULT: '#0f7a52',
          50: '#eef9f4',
          100: '#d5f1e4',
          200: '#ade3cb',
          300: '#78ceac',
          400: '#41b289',
          500: '#1f966d',
          600: '#0f7a52',
          700: '#0c6242',
          800: '#0c4e36',
          900: '#0b402d',
        },
        canvas: '#f4f6f5',
      },
      borderRadius: {
        card: '16px',
      },
    },
  },
  plugins: [],
};
