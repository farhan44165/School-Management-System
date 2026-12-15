export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'Inter', '-apple-system', 'BlinkMacSystemFont', '"Segoe UI"', 'Roboto', 'sans-serif'],
      },
      colors: {
        primary: {
          50: '#eefafa',
          100: '#d4f3f4',
          200: '#aae7e9',
          300: '#6dd9dc',
          400: '#36c4c8',
          500: '#14b2b7',
          600: '#11999D',
          700: '#0e7f83',
          800: '#0b6568',
          900: '#084e51',
        },
      },
      screens: {
        xs: '480px',
      },
      borderRadius: {
        '2xl': '1rem',
        '3xl': '1.5rem',
      },
    },
  },
  plugins: [],
};
