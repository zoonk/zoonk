import { getString, isJsonObject } from "@zoonk/utils/json";
import { PROGRAM_LANGUAGE_IDS, isSandboxLanguage } from "./programs/program-languages";
import { RETIRED_RUNNERS } from "./retired-runners";

export const enabledRunnerIds = PROGRAM_LANGUAGE_IDS.filter(
  (id) => !isSandboxLanguage(id) || !RETIRED_RUNNERS.has(id),
);

function runnerLanguage(content: unknown) {
  return isJsonObject(content) && content.template === "codeRunner"
    ? getString(content.fields, "language")
    : null;
}

export function runnerLanguageProblem({ before, content }: { before?: unknown; content: unknown }) {
  const language = runnerLanguage(content);

  return language &&
    isSandboxLanguage(language) &&
    RETIRED_RUNNERS.has(language) &&
    language !== runnerLanguage(before)
    ? `The ${language} runner is retired. Use a code-reading exercise instead.`
    : null;
}
