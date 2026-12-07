const TYPES = ["feat", "fix", "refactor", "test", "chore"];
const HEADER = /^(?<type>[A-Za-z]+)(?:\((?<scope>[^)]*)\))?!?:\s*(?<message>.*)$/u;
const SCOPE = /^[a-z0-9][a-z0-9-]*$/u;
const REVERT = /^Revert ".+"/u;

const SCOPE_RULE =
  "The scope is the app or package that owns the change, such as `main`, `core`, `ai` or `apple`. A change across several takes the shared package that decides the behavior (`core`, `ai`, `learn`, `player`…); without one, `main` when web changes too, since it's the reference, otherwise the app with the most of the change. Work no app or package owns takes `agents`, `ci`, `deps`, `tooling` or `repo` (zoonk-commit skill, Scope).";

/**
 * What's wrong with a PR title, which becomes the squash commit's header on `main`, and what to
 * write instead; null when it is `type(scope): message`. A GitHub revert keeps its own title.
 */
export function titleProblem(title: string): string | null {
  if (REVERT.test(title)) {
    return null;
  }

  const { message = title, scope, type = "" } = HEADER.exec(title)?.groups ?? {};
  const types = TYPES.join(", ");

  if (!TYPES.includes(type)) {
    return `The title "${title}" doesn't start with a commit type (${types}). Write it as \`fix(<scope>): ${message}\` with the type that fits. ${SCOPE_RULE}`;
  }

  if (!scope || !SCOPE.test(scope)) {
    return `The title "${title}" has no scope. Write it as \`${type}(<scope>): ${message}\`. ${SCOPE_RULE}`;
  }

  if (!title.startsWith(`${type}(${scope}): `) || message.trim() === "") {
    return `The title "${title}" isn't \`type(scope): message\`. Write \`${type}(${scope}): \` and then what the change does.`;
  }

  return null;
}

if (import.meta.main) {
  const problem = titleProblem(process.env.PR_TITLE ?? "");

  if (problem !== null) {
    process.stderr.write(`${problem}\n`);
    process.exitCode = 1;
  }
}
