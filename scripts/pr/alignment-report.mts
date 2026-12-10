import { readCaptures } from "../verify/alignment-validate.mts";
import { evaluateFile } from "../verify/alignment.mts";
import { type AlignmentReport, readAlignment } from "./media.mts";
import { type Problem } from "./report.mts";

export type JudgedAlignment = AlignmentReport & { refused?: string };

/** A folder's captures, judged by the one evaluator whatever wrote them. */
function judge(report: AlignmentReport): JudgedAlignment {
  if (!report.captures?.length) {
    return report;
  }

  const read = readCaptures(report);

  if (read.kind !== "captures") {
    return { ...report, refused: read.kind === "invalid" ? read.problems : "no captures" };
  }

  return { ...report, ...evaluateFile(read.file) };
}

/** What a capture writer stores: its captures with their verdict, or none it can't judge. */
export function withVerdict(report: AlignmentReport): AlignmentReport {
  const { refused, ...judged } = judge(report);
  const { findings: _findings, summary: _summary, ...captured } = report;
  return refused === undefined ? judged : captured;
}

/**
 * A capture is judged once, when it's taken, so a rule that lands later, on main or in this
 * branch, never asks for a retake; `pnpm verify:alignment --write` judges a folder again. A
 * capture the evaluator can't read is refused whatever verdict it stores, and a folder stored
 * without one is judged here.
 */
export async function readJudgedAlignment(folder: string): Promise<JudgedAlignment | undefined> {
  const report = await readAlignment(folder);
  const judged = report && judge(report);
  return judged?.refused === undefined && report?.summary ? report : judged;
}

export function alignmentProblems({
  alignment,
  folder,
}: {
  alignment: JudgedAlignment;
  folder: string;
}): Problem[] {
  if (alignment.refused !== undefined) {
    const [first = ""] = alignment.refused.split("\n");
    const detail = `alignment.json isn't a capture the evaluator reads: ${first}`;
    return [{ detail, kind: "alignment", picture: folder }];
  }

  // The evaluator's verdict: what fails and what it couldn't measure, as `verify:alignment` fails.
  const { findings = [], summary = {} } = alignment;

  const messages = [
    ...new Set(
      findings.flatMap((finding) => {
        if (finding.level === "fail" && !finding.exception) {
          return [finding.message];
        }

        return finding.level === "not-measured" ? [`not measured: ${finding.message}`] : [];
      }),
    ),
  ];

  const counted = [
    ...(summary.unresolved ? [`${summary.unresolved} unresolved`] : []),
    ...(summary.notMeasured ? [`${summary.notMeasured} not measured`] : []),
  ];

  const missing = summary.scenariosMissing ?? 0;
  const details = messages.length > 0 ? messages : counted;

  const problems: Problem[] = details.map((detail) => ({
    detail,
    kind: "alignment",
    picture: folder,
  }));

  return missing > 0
    ? [...problems, { detail: `${missing} missing`, kind: "scenarios", picture: folder }]
    : problems;
}
