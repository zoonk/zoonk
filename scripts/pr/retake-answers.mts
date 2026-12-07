import { statSync } from "node:fs";
import { type History, buildHas } from "./fix-shown.mts";
import { type CaptureItem, type Finding, buildOf, isRecorded } from "./media.mts";
import { resolveCommit } from "./provenance.mts";
import { checkedRetake, isAsked } from "./read-pictures.mts";
import { type Picture } from "./tile-pairs.mts";

/**
 * What the reader said of each finding a retake's sheet listed: gone from it, or still there. An
 * answer is the finding's id, for every retake that lists it, or `<id>@<picture>` for one of them.
 */
export type Answers = { gone: string[]; still: string[] };

type Asked = { id: string; picture: string };

function label({ id, picture }: Asked): string {
  return `${id}@${picture}`;
}

function names(answers: string[], { id, picture }: Asked): boolean {
  return answers.some((answer) => answer === id || answer === `${id}@${picture}`);
}

/**
 * `read` takes one folder, so ids typed after one `--gone` or `--still` land here: as extra folders,
 * or with no folder given, as the folder itself.
 */
export function readFolder(positionals: string[]): string | undefined {
  const [folder] = positionals;

  if (
    positionals.length > 1 ||
    (folder && !statSync(folder, { throwIfNoEntry: false })?.isDirectory())
  ) {
    throw new Error(
      `read takes one folder, not ${positionals.join(", ")}. Give each id its own flag: --gone <id> --gone <id> --still <id>.`,
    );
  }

  return folder;
}

export function answerFor(answers: Answers, asked: Asked): "gone" | "still" | undefined {
  if (names(answers.still, asked)) {
    return "still";
  }

  return names(answers.gone, asked) ? "gone" : undefined;
}

function listed(unread: Picture[]): Asked[] {
  return unread.flatMap(({ id: picture, item }) =>
    (checkedRetake(item)?.findings.filter(isAsked) ?? []).map(({ id }) => ({ id, picture })),
  );
}

export function answersProblem({
  answers,
  entries,
  unread,
}: {
  answers: Answers;
  entries: { files: string[]; finding: Finding }[];
  unread: Picture[];
}): string | undefined {
  const asked = listed(unread);

  const reported = ({ id, picture }: Asked) =>
    entries.some(({ files, finding }) => finding.id === id && files.includes(picture));

  const strays = [...answers.gone, ...answers.still].filter(
    (answer) => !asked.some((one) => answer === one.id || answer === label(one)),
  );

  const both = asked.filter(
    (one) => names(answers.gone, one) && (names(answers.still, one) || reported(one)),
  );

  const missing = asked.filter((one) => !answerFor(answers, one) && !reported(one));

  if (strays.length > 0) {
    return `These answers name no finding READ.md lists for a retake: ${strays.join(", ")}`;
  }

  if (both.length > 0) {
    return `These findings are answered both gone and still there: ${both.map((one) => label(one)).join(", ")}`;
  }

  return missing.length > 0
    ? `Answer each finding READ.md lists for a retake: --gone <id> when the retake no longer shows it, --still <id> when it does, or <id>@<picture> for one picture of several. Unanswered: ${missing.map((one) => label(one)).join(", ")}`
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
  answer,
  finding,
  fixedBy,
}: {
  answer: "gone" | "still" | undefined;
  finding: Finding;
  fixedBy: string;
}): Finding {
  if (answer === "still") {
    return reopen(finding);
  }

  if (answer === "gone" && finding.state !== "fixed") {
    return { ...reopen(finding), commit: fixedBy, state: "fixed" };
  }

  return finding;
}

export async function fixingCommit(item: CaptureItem, repository: string): Promise<string> {
  const { commit } = buildOf(item);
  return commit === "unknown" ? resolveCommit({ repository, revision: "HEAD" }) : commit;
}

/** One commit with the same uncommitted changes, or for an emulator's app, which names none, one install. */
function sameBuild(faulted: CaptureItem, retake: CaptureItem): boolean {
  const before = buildOf(faulted);
  const after = buildOf(retake);

  if (before.commit === "unknown" || after.commit === "unknown") {
    return before.id === after.id;
  }

  return before.commit === after.commit && before.changes === after.changes;
}

/**
 * A finding gone from a retake of a build that already had the retake's fix was hidden by something
 * else, such as a shuffled order: nothing fixed it. That's one build, or an emulator's install that
 * already had the fix, which a reinstall of the same app doesn't change.
 */
export async function hiddenProblem({
  answers,
  history,
  repository,
  unread,
}: {
  answers: Answers;
  history: History;
  repository: string;
  unread: Picture[];
}): Promise<string | undefined> {
  const hidden = await Promise.all(
    unread.map(async ({ id: picture, item }) => {
      const build = "retakes" in item ? item.retakes?.build : undefined;

      if (!build || !isRecorded(item)) {
        return [];
      }

      const faulted = { ...item, build };

      const alreadyFixed =
        sameBuild(faulted, item) ||
        (buildOf(faulted).commit === "unknown" &&
          (await buildHas({ fix: await fixingCommit(item, repository), history, item: faulted })));

      if (!alreadyFixed) {
        return [];
      }

      return (checkedRetake(item)?.findings.filter(isAsked) ?? []).flatMap(({ id, state }) =>
        state !== "fixed" && answerFor(answers, { id, picture }) === "gone"
          ? [`${id}@${picture}`]
          : [],
      );
    }),
  );

  const named = hidden.flat();

  return named.length > 0
    ? `These retakes come from a build that already had their fix, so no change fixed these findings: ${named.join(", ")}. Answer --still, or fix it and retake.`
    : undefined;
}
