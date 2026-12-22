import { createBaseConfig } from "@zoonk/e2e/base.config";

const config = { ...createBaseConfig({ testDir: "./e2e" }), fullyParallel: false, workers: 1 };

export default config;
