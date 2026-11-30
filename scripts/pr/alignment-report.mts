import { readCaptures } from "../verify/alignment-validate.mts";
import { evaluateFile } from "../verify/alignment.mts";
import { type AlignmentReport, readAlignment } from "./media.mts";

export type JudgedAlignment = AlignmentReport & { refused?: string };

/**
 * The captures a folder holds are judged here, by the one evaluator, whatever wrote them: a native
 * capture stores captures without findings, and stored findings could be older than the rules.
 */
export async function readJudgedAlignment(folder: string): Promise<JudgedAlignment | undefined> {
  const report = await readAlignment(folder);

  if (!report?.captures?.length) {
    return report;
  }

  const read = readCaptures(report);

  if (read.kind !== "captures") {
    return { ...report, refused: read.kind === "invalid" ? read.problems : "no captures" };
  }

  return { ...report, ...evaluateFile(read.file) };
}
