import { withoutQuotedText } from "./shell-text.mts";

export const OWNERS_CLICK =
  "Approving or refusing a pending deployment, and changing what an environment asks for, are the owner's clicks: they put a build in front of every learner. Give them the run's link and wait.";

const API_TOOL = /\b(?:gh\s+api|curl)\b/u;
const API_CALL = /\b(?:gh\s+api|curl)\b(?:[^'";&|\n]|'[^']*'|"(?:\\.|[^"\\])*")*/gu;

/** `gh api` reads unless it's given a method or a body. `-iXPOST` and `-XPOST` are the same flag. */
const API_WRITE =
  /\s(?:-[a-z]*X[\s=]*|--method[\s=]+)(?:POST|PUT|PATCH|DELETE)\b|\s(?:-i?f|--(?:raw-)?field\b|--input\b)/iu;

const APPROVAL_PATH =
  /\/pending_deployments\b|\/deployment_protection_rule\b|\/environments\/[^/\s]+(?:\/?(?=[\s?]|$)|\/deployment[-_])/u;

const APPROVAL_MUTATION =
  /\b(?:approveDeployments|rejectDeployments|(?:create|update|delete)Environment)\b/u;

function unquoteWords(command: string): string {
  return command.replaceAll(
    /'(?<single>[^'\s;&|]*)'|"(?<double>[^"\s;&|]*)"/gu,
    "$<single>$<double>",
  );
}

export function decidesDeployment(command: string): boolean {
  const typed = command.replaceAll("\\\n", " ");

  if (!API_TOOL.test(withoutQuotedText(typed))) {
    return false;
  }

  const joined = unquoteWords(typed);
  const calls = (joined.match(API_CALL) ?? []).map((call) => call.replaceAll(/['"]/gu, ""));

  // A GraphQL query can reach the call from a variable, a pipe or a heredoc.
  return (
    APPROVAL_MUTATION.test(command) ||
    calls.some(
      (call) => APPROVAL_PATH.test(call) && (call.startsWith("curl") || API_WRITE.test(call)),
    )
  );
}
