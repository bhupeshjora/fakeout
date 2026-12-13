const path = require('path');

/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [path.join(__dirname, 'index.html'), path.join(__dirname, 'src/**/*.{ts,tsx}')],
  theme: {
    extend: {
      colors: {
        obsidian: '#0A0A0F',
        ink: '#14141C',
        line: '#2A2A36',
        strike: '#FF2D3A',
        steal: '#F5B325',
        shield: '#2DE2F0',
        mist: '#9A9AA8',
        paper: '#F4F4F6',
      },
      fontFamily: {
        display: ['"Space Grotesk"', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'monospace'],
      },
      boxShadow: {
        strike: '0 0 0 1px #FF2D3A, 0 8px 28px rgba(255, 45, 58, 0.28)',
        steal: '0 0 0 1px #F5B325, 0 8px 28px rgba(245, 179, 37, 0.28)',
        shield: '0 0 0 1px #2DE2F0, 0 8px 28px rgba(45, 226, 240, 0.25)',
      },
    },
  },
  plugins: [],
};
