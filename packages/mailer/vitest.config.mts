import "../testing/src/refuse-live-zoonk.mjs";
import { defineConfig } from "vitest/config";

export default defineConfig({ resolve: { tsconfigPaths: true }, test: { environment: "node" } });
