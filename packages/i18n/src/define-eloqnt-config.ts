import { fileURLToPath } from "node:url";
import { defineConfig } from "@eloqnt/cli";
import { codexCli } from "ai-sdk-provider-codex-cli";

/** Runs a trusted Codex CLI from outside the repo, not the optional binary the provider can install under node_modules. */
function getCodexPath() {
  return process.env.CODEX_PATH ?? "codex";
}

/** @public */
export default function defineEloqntConfig({
  srcPath = "./src",
}: { srcPath?: "./src" | null } = {}) {
  return defineConfig({
    messages: {
      format: "po",
      locales: "infer",
      path: process.env.ELOQNT_MESSAGES_PATH ?? "./messages",
      sourceLocale: "en",
    },
    // Luna rather than Sol at xhigh, which ranked best in a blind read: translation runs thousands of
    // times a week on the Codex subscription, and its cost matters more than a slightly better string.
    model: codexCli("gpt-6-luna", {
      codexPath: getCodexPath(),
      // Codex otherwise sends AGENTS.md, memories, the skills list and agent context with every
      // request, about 80% of each translation's input. The apps list changes between runs, so
      // with it the prompt cache stops before Eloqnt's rules and style guide.
      configOverrides: {
        "features.apps": false,
        "features.memories": false,
        include_apps_instructions: false,
        include_collaboration_mode_instructions: false,
        include_environment_context: false,
        include_permissions_instructions: false,
        project_doc_max_bytes: 0,
        "skills.include_instructions": false,
      },
      reasoningEffort: "high",
    }),
    srcPath: srcPath ?? undefined,
    styleguides: fileURLToPath(new URL("../.eloqnt", import.meta.url)),
  });
}
