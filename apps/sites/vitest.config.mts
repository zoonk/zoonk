import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: { server: { deps: { inline: ["next-intl", "use-intl"] } } },
});
