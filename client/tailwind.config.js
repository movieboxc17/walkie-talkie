/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        panel: '#12160f',
        panelLight: '#1a2117',
        accent: '#8fe388',
        accentDim: '#4f7a4a',
        warn: '#e3a838',
        danger: '#e35a5a',
      },
      fontFamily: {
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
    },
  },
  plugins: [],
};
