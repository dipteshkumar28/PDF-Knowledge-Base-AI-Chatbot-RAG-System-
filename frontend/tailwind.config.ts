import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: {
          950: "#12181B",
          900: "#1B2328",
          800: "#242E34",
          700: "#334049",
        },
        paper: {
          50: "#FAF8F3",
          100: "#F3EFE4",
          200: "#E9E2D2",
        },
        amber: {
          500: "#C08A2E",
          600: "#A6752A",
        },
        teal: {
          500: "#2F7A6E",
          600: "#256259",
        },
      },
      fontFamily: {
        display: ["var(--font-display)", "Georgia", "serif"],
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
        mono: ["var(--font-mono)", "ui-monospace", "monospace"],
      },
      borderRadius: {
        sm: "4px",
        md: "8px",
        lg: "12px",
      },
    },
  },
  plugins: [require("@tailwindcss/typography")],
};

export default config;
