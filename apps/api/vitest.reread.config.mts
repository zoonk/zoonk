import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { type Plugin, defineConfig } from "vitest/config";
import workflowConfig from "./vitest.workflow.config.mts";

type Alias = { find: RegExp | string; replacement: string };

/** Prompts are Markdown files the app's build reads as text; the test config reads them as paths. */
const markdownAsText: Plugin = {
  enforce: "pre",
  load(id: string) {
    return id.endsWith(".md")
      ? `export default ${JSON.stringify(readFileSync(id, "utf8"))};`
      : null;
  },
  name: "markdown-as-text",
};

function isAlias(value: unknown): value is Alias {
  return typeof value === "object" && value !== null && "find" in value && "replacement" in value;
}

const {
  AI_GATEWAY_API_KEY: _key,
  GOOGLE_GENERATIVE_AI_API_KEY: _google,
  ...env
} = workflowConfig.test?.env ?? {};

const aliases: Alias[] = [workflowConfig.resolve?.alias].flat().filter((alias) => isAlias(alias));

/**
 * `pnpm exam:reread` runs production's re-read workflow on this checkout's code with real models, so
 * it reads prompts as text and sends model calls with this machine's gateway credential.
 */
export default defineConfig({
  ...workflowConfig,
  assetsInclude: [],
  plugins: [markdownAsText, ...(workflowConfig.plugins ?? [])],
  resolve: {
    ...workflowConfig.resolve,
    alias: [
      {
        find: /^@zoonk\/ai\/_utils\/block-test-gateway-fetch$/u,
        replacement: resolve(import.meta.dirname, "./scripts/exam-reread/gateway-fetch.ts"),
      },
      ...aliases,
    ],
  },
  test: {
    ...workflowConfig.test,
    env,
    include: ["scripts/**/*.reread.ts"],
    maxWorkers: 1,
    silent: false,
  },
});
