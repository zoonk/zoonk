import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { installedSkills, isFile } from "./third-party-skills.mts";

const DOCUMENTS = ["AGENTS.md", ".agents/", ".github/", "apps/", "packages/", "scripts/"];

/** Prompts, eval results, fixtures and what an app publishes are data, not instructions. */
const NOT_INSTRUCTIONS =
  /(?:^|\/)(?:_test-fixtures|\.eloqnt|eval-results|fixtures|npm|public)\/|^packages\/ai\/src\/|^apps\/evals\/(?:data|src)\//u;

const AMOUNT = String.raw`\d[\d.,]*(?:\s?(?:to|–|-)\s?\d[\d.,]*)?\s?`;
const UNIT = String.raw`(?:%|percent|ms|s|seconds?|minutes?|hours?|[KMG]B|times|x)`;

const MONTH =
  "(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec|January|February|March|April|June|July|August|September|October|November|December)";

const MEASUREMENTS = [
  new RegExp(
    String.raw`(?<!(?:up to|at least|at most|over|under|within) )\b${AMOUNT}${UNIT} (?:sooner|longer|faster|slower|cheaper|smaller|bigger|larger|lighter|less|fewer)\b`,
    "iu",
  ),
  new RegExp(String.raw`\b(?:took|saved|ran out of)(?: \w+){0,3} ${AMOUNT}${UNIT}(?!\w)`, "u"),
  new RegExp(
    String.raw`\b(?:takes?|saves?|measured|reads?|holds|costs?)(?: \w+){0,3} (?:about |around |roughly |~)${AMOUNT}${UNIT}(?!\w)`,
    "u",
  ),
  new RegExp(String.raw`\([^()]*\b(?:\d{1,2} ${MONTH}|${MONTH} \d{1,2},|${MONTH}) 20\d\d\)`, "u"),
  /\([^()]*\b20\d\d-\d\d-\d\d\)/u,
];

/** Code, quotes and quoted posts are examples; a link's text and address cite a source. */
function withoutExamples(line: string): string {
  return line.startsWith(">")
    ? ""
    : line
        .replaceAll(/`[^`]*`/gu, "")
        .replaceAll(/\[[^\]]*\]\([^)]*\)/gu, "")
        .replaceAll(/["“][^"”]*["”]/gu, "");
}

function instructionLines(markdown: string): string[] {
  return markdown
    .replaceAll(/^(?:```|~~~)[^]*?^(?:```|~~~)[^\n]*$/gmu, (block) =>
      block.replaceAll(/[^\n]/gu, ""),
    )
    .split("\n")
    .map((line) => withoutExamples(line));
}

function documents(root: string): string[] {
  const installed = installedSkills(root);

  const listed = ["ls-files", "-z", "--cached", "--others", "--exclude-standard", "*.md"];

  return execFileSync("git", listed, { cwd: root, encoding: "utf8" })
    .split("\0")
    .filter(
      (file) =>
        DOCUMENTS.some((place) => file.startsWith(place)) &&
        !NOT_INSTRUCTIONS.test(file) &&
        isFile(join(root, file)) &&
        !installed.has(/^\.agents\/skills\/(?<name>[^/]+)\//u.exec(file)?.groups?.name ?? ""),
    );
}

/** What one run measured, and the day it did, stop being true without anyone noticing. */
export function staleMeasurements(markdown: string): { line: number; text: string }[] {
  return instructionLines(markdown).flatMap((text, index) =>
    MEASUREMENTS.flatMap((pattern) => pattern.exec(text)?.[0] ?? []).map((found) => ({
      line: index + 1,
      text: found,
    })),
  );
}

export function instructionMeasurementProblems(root: string): string[] {
  return documents(root).flatMap((file) =>
    staleMeasurements(readFileSync(join(root, file), "utf8")).map(
      ({ line, text }) =>
        `${file}:${line}: "${text}" goes stale. Say what it means for the next task and put the number in the pull request (.agents/guides/instruction-changes.md#writing-one).`,
    ),
  );
}
