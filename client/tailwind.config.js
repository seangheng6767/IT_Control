export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: { extend: { colors: {
    navy: { 950: '#050d1d', 900: '#071226', 800: '#0b1a33', 700: '#10244a', 600: '#17325f', 500: '#1e3f78' },
    accent: { DEFAULT: '#22d3ee', blue: '#3b82f6' },
  }, fontFamily: { sans: ['Inter', 'ui-sans-serif', 'system-ui', 'Segoe UI', 'Roboto', 'sans-serif'] } } },
  plugins: [],
};
