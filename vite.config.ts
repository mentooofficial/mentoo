// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - TanStack devtools (dev-only, first), tanstackStart, viteReact, tailwindcss, tsConfigPaths,
//     nitro (build-only using cloudflare as a default target), VITE_* env injection, @ path alias,
//     React/TanStack dedupe, error logger plugins, and sandbox detection (port/host/strictPort).
// Never set ssr.external or resolve.external: the Worker has no runtime module resolution, so
// the build fails. Never add compression (compressPublicAssets, vite-plugin-compression):
// hosting already compresses at the edge.
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { loadEnv } from "vite";
import { defineConfig } from "@lovable.dev/vite-tanstack-config";

const mode = process.env.NODE_ENV === "production" ? "production" : "development";
const fileEnv = loadEnv(mode, process.cwd(), "");

// Prefer live process.env (Netlify / CI secrets) over .env files so deploy
// env vars are not replaced with an empty string baked at config-eval time.
const openRouterKey =
  process.env.OPENROUTER_API_KEY?.trim() || fileEnv.OPENROUTER_API_KEY?.trim() || "";
const openRouterSite =
  process.env.OPENROUTER_SITE_URL?.trim() || fileEnv.OPENROUTER_SITE_URL?.trim() || "";

const onNetlify =
  process.env.NETLIFY === "true" || process.env.NITRO_PRESET === "netlify";

export default defineConfig({
  // Pin Nitro to Netlify when deploying there; otherwise keep Lovable's
  // Cloudflare defaultPreset (auto-detect still works for other hosts).
  nitro: onNetlify ? { preset: "netlify" } : undefined,
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
  vite: {
    server: {
      host: "127.0.0.1",
      port: 8080,
      strictPort: true,
    },
    // Only define when we actually have a value. Defining "" would freeze an
    // empty key into the server bundle and hide Netlify runtime env vars.
    define: openRouterKey
      ? {
          "process.env.OPENROUTER_API_KEY": JSON.stringify(openRouterKey),
          "process.env.OPENROUTER_SITE_URL": JSON.stringify(openRouterSite),
        }
      : {},
  },
});
