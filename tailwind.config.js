/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./pride_guys.html",
    "./ftlm.html",
    "./src/**/*.{js,ts,jsx,tsx,html}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        mono: ['"JetBrains Mono"', '"Courier Prime"', 'monospace'],
        fredoka: ['Fredoka', 'cursive', 'sans-serif'],
        sans: ['"Plus Jakarta Sans"', 'sans-serif'],
        editorial: ['"Playfair Display"', 'Georgia', '"Times New Roman"', 'serif'],
        broadsheet: ['"Source Serif 4"', 'Georgia', '"Times New Roman"', 'serif'],
      },
      colors: {
        crt: {
          bg: '#040d06',
          card: '#08170b',
          cardborder: '#00aa44',
          green: '#00ff66',
          dimGreen: '#00b347',
          darkGreen: '#00441a',
          bright: '#66ff99',
          amber: '#ffb700',
          alertRed: '#ff3333'
        },
        ftlm: {
          paper: '#f3ede0',
          sheet: '#faf6ec',
          cotton: '#fffdf8',
          header: '#e8e0cd',
          hover: '#eee6d4',
          ink: '#191d19',
          slate: '#3c463d',
          muted: '#626b61',
          green: '#16422c',
          greenHover: '#1f5a3c',
          greenTint: '#e8f1eb',
          greenSoft: '#d3e7da',
          greenRule: '#9ec0ab',
          brass: '#855a16',
          brassRule: '#bfa054',
          brassTint: '#f7efd9',
          crimson: '#9b2626',
          crimsonTint: '#faeceb',
          crimsonRule: '#d99b9b',
          rule: '#cfc5ae',
          rowRule: '#e2d9c5'
        }
      }
    },
  },
  plugins: [],
}
