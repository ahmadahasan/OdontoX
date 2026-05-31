import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  assetsInclude: ["**/*.svg", "**/*.csv", "**/*.png", "**/*.jpg", "**/*.jpeg"],
  server: {
    host: true,
    allowedHosts: true,
    // Allow imports from `OdontoX/shared/` (single source of truth for
    // detection constants, loaded via app/lib/detection-constants.ts).
    fs: {
      allow: [".."],
    },
  },
});
