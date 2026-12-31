import { defineCloudflareConfig, type OpenNextConfig } from "@opennextjs/cloudflare";

const config: OpenNextConfig = {
  ...defineCloudflareConfig({
    // Para ativar cache incremental em R2 no futuro:
    // https://opennext.js.org/cloudflare/caching
  }),
  // Evita recursão quando `npm run build` executa `opennextjs-cloudflare build` no Cloudflare Workers Builds
  buildCommand: "npm run build:next",
};

export default config;
