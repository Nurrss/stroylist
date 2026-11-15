import type { Config } from "tailwindcss";

// Design tokens from CLAUDE.md §3
export default {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        bg: "#F5F6F8",
        surface: "#FFFFFF",
        line: "#E3E6EB",
        field: "#D5DAE1",
        divider: "#EEF0F3",
        ink: "#0E1525",
        text2: "#3A4556",
        muted: "#556070",
        faint: "#8590A0",
        thead: "#F7F8FA",
        chip: "#F0F2F5",
        primary: { DEFAULT: "#2443B8", hover: "#1C3594", soft: "#EAEEFB", onsoft: "#1C3594" },
        accent: { DEFAULT: "#F2A531", soft: "#FFF4DF", on: "#7A4B00", deep: "#5C3900", border: "#F5D9A3" },
        success: { soft: "#E7F5EE", on: "#0F6B41", icon: "#0F7A4A" },
        dark: { DEFAULT: "#0E1525", 2: "#1F2A44", 3: "#1A2440", text: "#B9C2D3" },
      },
      fontFamily: { sans: ["var(--font-inter)", "Inter", "system-ui", "sans-serif"] },
      borderRadius: { sm8: "8px", md10: "10px", lg12: "12px", xl16: "16px", xl18: "18px", xl20: "20px" },
    },
  },
  plugins: [],
} satisfies Config;
