import "../../packages/testing/src/refuse-live-zoonk.mjs";
import { defineConfig } from "vitest/config";

const PRINTING_TAKES_MS = 60_000;

export default defineConfig({ test: { environment: "node", testTimeout: PRINTING_TAKES_MS } });
