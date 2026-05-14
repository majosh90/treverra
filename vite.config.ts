import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { spawnSync } from "node:child_process";
import { componentTagger } from "lovable-tagger";

function generateSitemapPlugin() {
  let ran = false;
  const run = () => {
    if (ran) return;
    ran = true;
    const r = spawnSync("node", ["scripts/generate-sitemap.mjs"], {
      stdio: "inherit",
    });
    if (r.status !== 0) console.warn("[sitemap] generator exited non-zero");
  };
  return {
    name: "treverra-generate-sitemap",
    buildStart() {
      run();
    },
  };
}

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
  server: {
    host: "::",
    port: 8080,
    hmr: {
      overlay: false,
    },
  },
  plugins: [
    react(),
    generateSitemapPlugin(),
    mode === "development" && componentTagger(),
  ].filter(Boolean),
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
    dedupe: ["react", "react-dom", "react/jsx-runtime", "react/jsx-dev-runtime", "@tanstack/react-query", "@tanstack/query-core"],
  },
}));
