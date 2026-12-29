/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"IBM Plex Sans Arabic"', '"Cairo"', "system-ui", "sans-serif"],
        quran: ['"Amiri"', '"Scheherazade New"', "serif"],
        mono: ['"JetBrains Mono"', "ui-monospace", "monospace"],
      },
      colors: {
        obsidian: {
          950: "#030304",
          900: "#070709",
          850: "#0c0c10",
          800: "#121217",
          700: "#1b1b22",
        },
        gold: {
          300: "#fde68a",
          400: "#f5c86b",
          500: "#eab308",
        },
      },
      boxShadow: {
        notch: "0 20px 60px rgba(0, 0, 0, 0.85), 0 0 0 1px rgba(255, 255, 255, 0.08)",
        goldGlow: "0 0 24px rgba(245, 200, 107, 0.16), inset 0 0 0 1px rgba(245, 200, 107, 0.55)",
      },
    },
  },
  plugins: [],
};
