import { type CaptureItem, type Finding, buildOf } from "./media.mts";
import { resolveCommit } from "./provenance.mts";
import { checkedRetake, isAsked } from "./read-pictures.mts";
import { type Picture } from "./tile-pairs.mts";

/** What the reader said of each finding a retake's sheet listed: gone from it, or still there. */
export type Answers = { gone: string[]; still: string[] };

export function answersProblem({
  answers: { gone, still },
  entries,
  unread,
}: {
  answers: Answers;
  entries: { finding: Finding }[];
  unread: Picture[];
}): string | undefined {
  const asked = new Set(
    unread
      .flatMap(({ item }) => checkedRetake(item)?.findings.filter(isAsked) ?? [])
      .map(({ id }) => id),
  );

  const reported = new Set(entries.map(({ finding }) => finding.id));
  const strays = [...gone, ...still].filter((id) => !asked.has(id));
  const both = gone.filter((id) => still.includes(id) || reported.has(id));

  const missing = [...asked].filter(
    (id) => !gone.includes(id) && !still.includes(id) && !reported.has(id),
  );

  if (strays.length > 0) {
    return `These answers name no finding READ.md lists for a retake: ${strays.join(", ")}`;
  }

  if (both.length > 0) {
    return `These findings are answered both gone and still there: ${both.join(", ")}`;
  }

  return missing.length > 0
    ? `Answer each finding READ.md lists for a retake: --gone <id> when the retake no longer shows it, --still <id> when it does. Unanswered: ${missing.join(", ")}`
    : undefined;
}

function reopen({ before, crop, id, measurement, misleads, rule, text }: Finding): Finding {
  return { before, crop, id, measurement, misleads, rule, state: "open", text };
}

/**
 * A finding the reader no longer sees on the retake closes as fixed by the retake's own build, which
 * shows the fix, or for an emulator's app, which names none, by the checkout's head; one marked
 * fixed keeps its commit.
 */
export function answerFinding({
  answers,
  finding,
  fixedBy,
}: {
  answers: Answers;
  fixedBy: string;
  finding: Finding;
}): Finding {
  if (answers.still.includes(finding.id)) {
    return reopen(finding);
  }

  if (answers.gone.includes(finding.id) && finding.state !== "fixed") {
    return { ...reopen(finding), commit: fixedBy, state: "fixed" };
  }

  return finding;
}

export async function fixingCommit(item: CaptureItem, repository: string): Promise<string> {
  const { commit } = buildOf(item);
  return commit === "unknown" ? resolveCommit({ repository, revision: "HEAD" }) : commit;
}
