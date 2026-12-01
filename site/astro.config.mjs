import { defineConfig } from "astro/config";
import tailwindcss from "tailwindcss";
import autoprefixer from "autoprefixer";
import mdx from "@astrojs/mdx";
import sitemap from "@astrojs/sitemap";

export default defineConfig({
  site: "https://solarmap.ph",
  integrations: [mdx(), sitemap()],
  output: "static",
  vite: {
    css: { postcss: { plugins: [tailwindcss(), autoprefixer()] } },
    ssr: {
      noExternal: ["maplibre-gl"],
    },
  },
});
