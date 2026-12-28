import "../../packages/testing/src/refuse-live-zoonk.mjs";
import { defineConfig } from "vitest/config";

export default defineConfig({ test: { environment: "node", include: ["src/**/*.test.ts"] } });
