import type { Config } from "tailwindcss";
import colors from "tailwindcss/colors";
import plugin from "tailwindcss/plugin";

/**
 * Light / dark theme: the colours the UI uses (zinc, emerald, rose, amber, sky, white) are CSS variables.
 * Dark values are Tailwind's defaults; the light theme (html[data-theme="light"]) swaps the scales.
 */
const STEPS = ["50", "100", "200", "300", "400", "500", "600", "700", "800", "900", "950"] as const;
const FAMILIES = ["zinc", "emerald", "rose", "amber", "sky"] as const;

const toRgb = (hex: string) => {
  const h = hex.replace("#", "");
  return `${parseInt(h.slice(0, 2), 16)} ${parseInt(h.slice(2, 4), 16)} ${parseInt(h.slice(4, 6), 16)}`;
};

const INVERT: Record<string, string> = {
  "50": "950", "100": "900", "200": "800", "300": "700", "400": "600", "500": "500",
  "600": "400", "700": "300", "800": "200", "900": "100", "950": "50",
};

// hand-tuned light neutrals (page background, cards, borders, text)
const LIGHT_ZINC: Record<string, string> = {
  "950": "245 246 248", "900": "255 255 255", "800": "228 228 231", "700": "212 212 216", "600": "161 161 170",
  "500": "113 113 122", "400": "82 82 91", "300": "63 63 70", "200": "39 39 42", "100": "24 24 27", "50": "9 9 11",
};

const darkVars: Record<string, string> = { "--c-white": "255 255 255" };
const lightVars: Record<string, string> = { "--c-white": "0 0 0" };
const colorExtend: Record<string, Record<string, string> | string> = { white: "rgb(var(--c-white) / <alpha-value>)" };

for (const fam of FAMILIES) {
  const base = (colors as unknown as Record<string, Record<string, string>>)[fam];
  colorExtend[fam] = {};
  for (const step of STEPS) {
    darkVars[`--c-${fam}-${step}`] = toRgb(base[step]);
    let light = toRgb(base[INVERT[step]]);
    if (fam === "zinc") light = LIGHT_ZINC[step];
    if (fam === "emerald" && step === "500") light = toRgb(base["600"]); // stronger button colour on white
    if (fam === "emerald" && step === "600") light = toRgb(base["700"]);
    lightVars[`--c-${fam}-${step}`] = light;
    (colorExtend[fam] as Record<string, string>)[step] = `rgb(var(--c-${fam}-${step}) / <alpha-value>)`;
  }
}

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: colorExtend as never,
      keyframes: {
        "menu-in": {
          "0%": { opacity: "0", transform: "translateY(-8px) scale(0.94)" },
          "100%": { opacity: "1", transform: "translateY(0) scale(1)" },
        },
        "item-in": {
          "0%": { opacity: "0", transform: "translateX(10px)" },
          "100%": { opacity: "1", transform: "translateX(0)" },
        },
        "sheet-in": {
          "0%": { opacity: "0", transform: "translateY(24px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        "fade-in": { "0%": { opacity: "0" }, "100%": { opacity: "1" } },
        "float": {
          "0%,100%": { transform: "translateY(0)" },
          "50%": { transform: "translateY(-6px)" },
        },
      },
      animation: {
        "menu-in": "menu-in 220ms cubic-bezier(0.22, 1, 0.36, 1) both",
        "item-in": "item-in 300ms cubic-bezier(0.22, 1, 0.36, 1) both",
        "sheet-in": "sheet-in 280ms cubic-bezier(0.22, 1, 0.36, 1) both",
        "fade-in": "fade-in 200ms ease-out both",
        "float": "float 3.4s ease-in-out infinite",
      },
    },
  },
  plugins: [
    plugin(({ addBase }) => {
      addBase({
        ":root": darkVars,
        'html[data-theme="light"]': lightVars,
      });
    }),
  ],
};
export default config;
