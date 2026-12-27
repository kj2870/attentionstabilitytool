import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

// https://vite.dev/config/
export default defineConfig({
  root: "app",
  envDir: "..",
  plugins: [
    react(),
    VitePWA({
      // Not "autoUpdate": that reloads every open tab as soon as a new version
      // is deployed, which would cut off anyone in the middle of a sit.
      registerType: "prompt",
      // Files in /public to include in the precache (icons, video).
      includeAssets: [
        "favicon.svg",
        "icon-192.png",
        "icon-512.png",
        "icon-maskable.png",
        "apple-touch-icon.png",
      ],
      manifest: {
        name: "Drishti",
        short_name: "Drishti",
        description:
          "A daily ritual to train attention and calm the mind. Real-time eye-tracking meditation.",
        theme_color: "#0E0E10",
        background_color: "#0E0E10",
        display: "standalone",
        orientation: "portrait",
        start_url: "/",
        scope: "/",
        icons: [
          {
            src: "/icon-192.png",
            sizes: "192x192",
            type: "image/png",
          },
          {
            src: "/icon-512.png",
            sizes: "512x512",
            type: "image/png",
          },
          {
            src: "/icon-maskable.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
        ],
      },
      workbox: {
        globPatterns: ["**/*.{js,css,html,svg,png,webp,ico,woff,woff2}"],
        // Sound and video are stored when a session opens (lib/offlineMedia.ts).
        // They need range support: Safari won't play media without it.
        runtimeCaching: [
          {
            urlPattern: /\/assets\/[^/]+\.(?:mp4|mp3)$/,
            handler: "CacheFirst",
            options: {
              cacheName: "session-media",
              rangeRequests: true,
              cacheableResponse: { statuses: [200] },
              expiration: { maxEntries: 12, purgeOnQuotaError: true },
            },
          },
        ],
        // Don't cache MediaPipe WASM/model — they're large and update separately.
        navigateFallbackDenylist: [/^\/api\//, /\.task$/, /\.wasm$/],
      },
      devOptions: {
        // Enable service worker in dev so you can test PWA behavior locally.
        enabled: false,
      },
    }),
  ],
  build: {
    outDir: "../dist",
    emptyOutDir: true,
    rollupOptions: {
      output: {
        // Split heavy vendor deps so the landing page TTI isn't blocked by
        // session-only dependencies (MediaPipe vision is the biggest by far).
        manualChunks: {
          mediapipe: ["@mediapipe/tasks-vision"],
          supabase: ["@supabase/supabase-js"],
          react: ["react", "react-dom", "react-router-dom"],
        },
      },
    },
  },
});
