import { resolve } from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "server-only": resolve(import.meta.dirname, "__mocks__/server-only.ts") } },
  test: { environment: "node", server: { deps: { inline: ["next-intl", "use-intl"] } } },
});
