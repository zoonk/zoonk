import { readFileSync } from "node:fs";

const NUMBER = String.raw`\d+(?:[.,]\d+)*[km]?`;
const AUDIENCE = String.raw`(?:(?:daily|weekly|monthly|new|total|unique|active|returning|paid|paying|engaged|registered)\s+){0,3}(?:learners|users|accounts|subscribers|subscriptions|sign[ -]?ups?|registrations|customers)\b`;
const METRIC = String.raw`(?:${AUDIENCE}|[dwm]au|[am]rr|revenue|(?:engagement|retention|conversion|churn)(?: rate)?)`;
const VALUE = String.raw`\s*(?:[:=|]|of|at|was|were|from|to|went from|rose to|fell to|increased to|dropped to)?\s*[$€£]?${NUMBER}\b(?![.,]\d|\s*(?:ms|s|seconds?|minutes?|hours?|days?|bytes?|[km]i?b|queries|requests?|lessons?|steps?|attempts?|files?)\b)`;

const BUSINESS = [
  new RegExp(String.raw`\b${NUMBER}\s+${AUDIENCE}`, "iu"),
  new RegExp(String.raw`\b${METRIC}\b${VALUE}`, "iu"),
  /\b\d[\d,.]*%\s+(?:of (?:our )?(?:users|learners)|retention|conversion|churn|engagement)\b/iu,
  /[$€£]\d[\d,.]*\s+(?:in )?(?:revenue|[am]rr)\b/iu,
];

export function publicTextProblem(text: string): string | null {
  const plain = text.replaceAll(/[*_`~]/gu, "").replaceAll(/\s+/gu, " ");

  if (BUSINESS.some((pattern) => pattern.test(plain))) {
    return "Possible business figures. Describe the verified behavior or use a tiny invented example. Keep the figures in the private handoff.";
  }

  if (
    /\b[\w.+-]{1,64}@(?![\w.-]+\.test\b|example\.(?:com|net|org)\b)[\w.-]+\.[a-z]{2,}\b/iu.test(
      text,
    ) ||
    /\bauthorization:\s*(?:bearer|basic)\s+[\w.-]+|https?:\/\/(?:[\w-]+\.)?(?:posthog\.com|dashboard\.stripe\.com)\/(?:project|customers|payments)\//iu.test(
      text,
    )
  ) {
    return "Possible personal or operational data. Remove addresses, credentials and private links before posting.";
  }

  return null;
}

if (import.meta.main) {
  const draft = readFileSync(0, "utf8");
  const problem = draft.trim() ? publicTextProblem(draft) : "Pass the full draft on stdin.";

  if (problem) {
    process.stderr.write(`${problem}\n`);
    process.exitCode = 1;
  }
}
