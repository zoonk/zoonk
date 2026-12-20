import { readFileSync } from "node:fs";

const NUMBER = String.raw`\d+(?:[.,]\d+)*[km]?`;
const AUDIENCE = String.raw`(?:(?:daily|weekly|monthly|new|total|unique|active|returning|paid|paying|engaged|registered)\s+){0,3}(?:learners|users|accounts|subscribers|subscriptions|sign[ -]?ups?|registrations|customers)`;
const CONTENT = String.raw`(?:courses|chapters|lessons|activities|content items|pieces of content)`;
const INVENTORY = String.raw`(?:${CONTENT}|(?:course|lesson|content) count|catalog size)`;
const METRIC = String.raw`(?:${AUDIENCE}|[dwm]au|mrr|revenue|ai spend|(?:engagement|retention|conversion|churn)(?: rate)?)`;
const UNIT = String.raw`(?:ms|s|seconds?|minutes?|hours?|days?|bytes?|[km]i?b|[km]?hz|(?:sql )?(?:queries|statements?)|requests?|courses?|lessons?|steps?|attempts?|files?)`;
const VALUE = String.raw`\s*(?:[:=|(]|of|at|was|were|from|went from|rose to|fell to|increased to|dropped to)?\s*(?:about\s+)?[$€£]?${NUMBER}\b(?![.,]\d|\s*(?:(?:→|to)\s*${NUMBER}\s*)?${UNIT}\b)`;

const PRIVATE_FIGURES = [
  new RegExp(String.raw`\b${INVENTORY}\s*[:=|]${VALUE}`, "iu"),
  new RegExp(
    String.raw`\b(?:we have|(?:catalog|library|zoonk) (?:has|contains|size:)|total of)\s+${NUMBER}\s+(?:published )?${CONTENT}\b`,
    "iu",
  ),
  new RegExp(
    String.raw`\b${NUMBER}\s+(?:(?:total|published) ${CONTENT}|${CONTENT} in (?:production|total|(?:our|the) catalog))\b`,
    "iu",
  ),
  new RegExp(String.raw`\b${NUMBER}\s+(?:of (?:our )?)?${AUDIENCE}\b`, "iu"),
  new RegExp(String.raw`\b${METRIC}\b${VALUE}`, "iu"),
  new RegExp(String.raw`\bARR\b${VALUE}`, "u"),
  /\b\d[\d,.]*%\s+(?:of (?:our )?(?:users|learners)|retention|conversion|churn|engagement)\b/iu,
  /[$€£]\d[\d,.]*\s+(?:in )?(?:revenue|[am]rr)\b/iu,
];

function hasFigures(text: string): boolean {
  return PRIVATE_FIGURES.some((pattern) => pattern.test(text));
}

function cells(row: string): string[] {
  return row.trim().replace(/^\|/u, "").replace(/\|$/u, "").split("|");
}

const PERFORMANCE = /\b(?:sql|statements?|queries|requests?|median|latency|ms|bytes?|[km]i?b)\b/iu;

function hasPrivateFigures(text: string): boolean {
  const lines = text.split("\n");

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index] ?? "";

    if (hasFigures(line)) {
      return true;
    }

    if (line.includes("|") && /^[\s:|-]+$/u.test(line) && line.includes("-")) {
      const headers = cells(lines[index - 1] ?? "").map((cell) => cell.trim());

      while (lines[index + 1]?.includes("|")) {
        index += 1;
        const values = cells(lines[index] ?? "");

        if (values.some((value, column) => hasFigures(`${headers[column] ?? ""}: ${value}`))) {
          return true;
        }

        const row = values.map((value, column) =>
          PERFORMANCE.test(headers[column] ?? "") ? `${headers[column]}: ${value}` : value,
        );

        if (hasFigures(row.join("|"))) {
          return true;
        }
      }
    }
  }

  return false;
}

const ADDRESS = /\b[\w.+-]{1,64}@[\w.-]+\.[a-z]{2,}\b/giu;

const PUBLIC_ADDRESS =
  /^(?:security@zoonk\.com|noreply@(?:openai|anthropic)\.com|.+@example\.(?:com|net|org)|.+\.(?:test|example|invalid|localhost))$/iu;

const PRIVATE_LINK =
  /https?:\/\/(?:(?:[\w-]+\.)?posthog\.com\/(?:project|shared)\/|dashboard\.stripe\.com\/(?:customers|payments|subscriptions)\/|(?:[\w-]+\.)?sentry\.io\/issues\/|vercel\.com\/[\w-]+\/[\w-]+\/(?:logs|analytics|observability)\b)/iu;

function hasAddress(text: string): boolean {
  for (const match of text.matchAll(ADDRESS)) {
    const [address] = match;
    const remote = address.startsWith("git@") && text[match.index + address.length] === ":";

    if (
      !remote &&
      !/^(?:this@[A-Z]\w*\.|.+@\d+x\.(?:png|jpe?g|webp|gif|svg)$)/u.test(address) &&
      !PUBLIC_ADDRESS.test(address)
    ) {
      return true;
    }
  }

  return false;
}

export function publicTextProblem(text: string): string | null {
  const plain = text
    .replaceAll(/[*_`~]/gu, "")
    .replaceAll(/(?:\b(?:iOS|Android) |#)\d+(?:\.\d+)*/gu, "version")
    .replaceAll(/[^\S\n]+/gu, " ");

  if (hasPrivateFigures(plain)) {
    return "Possible business or inventory figures. Keep those totals in private chat and show the performance comparison in the PR.";
  }

  if (
    hasAddress(text) ||
    PRIVATE_LINK.test(text) ||
    /\bauthorization:\s*(?:bearer|basic)\s+[\w.-]+/iu.test(text)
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
