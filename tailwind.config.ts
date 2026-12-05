import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./lib/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#000000",
        paper: "#ffffff",
        sun: "#ffd60a",
        glass: "rgba(28, 28, 30, 0.72)",
      },
      boxShadow: {
        ios: "0 12px 36px rgba(0, 0, 0, 0.45)",
        "ios-card": "0 8px 28px rgba(0, 0, 0, 0.35)",
      },
      keyframes: {
        "ios-sheet-in": {
          "0%": { opacity: "0", transform: "translateY(10px) scale(0.98)" },
          "100%": { opacity: "1", transform: "translateY(0) scale(1)" },
        },
        "ios-pop-in": {
          "0%": { opacity: "0", transform: "scale(0.95)" },
          "100%": { opacity: "1", transform: "scale(1)" },
        },
        "ios-wave": {
          "0%, 100%": { transform: "scaleY(0.4)" },
          "50%": { transform: "scaleY(1)" },
        },
      },
      animation: {
        "ios-sheet": "ios-sheet-in 260ms cubic-bezier(0.22, 1, 0.36, 1) both",
        "ios-pop": "ios-pop-in 200ms cubic-bezier(0.22, 1, 0.36, 1) both",
        "ios-wave": "ios-wave 900ms ease-in-out infinite",
      },
    },
  },
  plugins: [],
};

export default config;