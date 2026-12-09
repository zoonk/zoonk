import "server-only";
import { prisma } from "@zoonk/db";
import { getReadingScripts, inReadingScript } from "@zoonk/utils/reading-script";
import { listUnvoicedTexts } from "../../audio/shared-speech-clips";
import { dialogueSimulatorTemplate } from "../activities/templates/languages";

/** A screen whose lines every voice failed this many runs stays silent until a learner taps one. */
const CLIP_FAILURES = 3;

const LESSONS_PER_SWEEP = 200;

type HeardLines = { language: string; texts: string[] };

/** A learner reading the language in another script taps the line as they read it. */
function inEveryScript({ language, text }: { language: string; text: string }): string[] {
  const scripts = getReadingScripts(language);

  return scripts.length === 0
    ? [text]
    : scripts.map((script) => inReadingScript({ language, script, text }));
}

/** The lines a screen plays when a learner taps one: a dialogue's other speaker and its best reply. */
function readHeardLines(content: unknown): HeardLines | null {
  const dialogue = dialogueSimulatorTemplate.content.safeParse(content);

  if (!dialogue.success) {
    return null;
  }

  const { language, lines, replies } = dialogue.data.fields;

  const texts = [
    ...lines.filter((line) => line.speaker === "them").map((line) => line.text),
    ...replies.filter((reply) => reply.isBest).map((reply) => reply.text),
  ];

  return { language, texts: texts.flatMap((text) => inEveryScript({ language, text })) };
}

/** Every write of a screen's content spreads this, so lines learners can hear get voiced ahead. */
export function owedClipsData(content: unknown): {
  clipFailures: number;
  clipsOwedAt: Date | null;
} {
  return { clipFailures: 0, clipsOwedAt: readHeardLines(content) ? new Date() : null };
}

/** A private lesson's lines are voiced only when its learner taps one, so none is stored unasked. */
const owesClips = {
  clipFailures: { lt: CLIP_FAILURES },
  clipsOwedAt: { not: null },
  lesson: { ownerId: null },
  retiredAt: null,
};

/** Internal bridge for the daily sweep: lessons with a screen whose lines are still owed, newest first. */
export async function listLessonsOwingClips(): Promise<string[]> {
  const lessons = await prisma.step.groupBy({
    by: ["lessonId"],
    orderBy: { lessonId: "desc" },
    take: LESSONS_PER_SWEEP,
    where: owesClips,
  });

  return lessons.map((lesson) => lesson.lessonId);
}

export type OwedClipStep = { clipFailures: number; clipsOwedAt: Date; id: string };

type OwedStepRow = OwedClipStep & { content: unknown };

async function readOwedSteps(lessonId: string): Promise<OwedStepRow[]> {
  const steps = await prisma.step.findMany({
    select: { clipFailures: true, clipsOwedAt: true, content: true, id: true },
    where: { ...owesClips, lessonId },
  });

  return steps.flatMap(({ clipsOwedAt, ...step }) =>
    clipsOwedAt ? [{ ...step, clipsOwedAt }] : [],
  );
}

async function listSilentLines(content: unknown): Promise<{ language: string; text: string }[]> {
  const heard = readHeardLines(content);

  if (!heard) {
    return [];
  }

  const texts = await listUnvoicedTexts(heard);
  return texts.map((text) => ({ language: heard.language, text }));
}

/** Internal workflow bridge: the lesson's screens that owe clips, and each line still silent once. */
export async function findOwedLessonClips(
  lessonId: string,
): Promise<{ lines: { language: string; text: string }[]; steps: OwedClipStep[] }> {
  const steps = await readOwedSteps(lessonId);
  const silent = await Promise.all(steps.map((step) => listSilentLines(step.content)));
  const lines = new Map(silent.flat().map((line) => [`${line.language}\n${line.text}`, line]));

  return { lines: [...lines.values()], steps: steps.map(({ content: _content, ...step }) => step) };
}

async function settleStep({
  countFailure,
  owed,
  step,
}: {
  countFailure: boolean;
  owed: OwedClipStep;
  step: OwedStepRow | undefined;
}): Promise<void> {
  const silent = step ? await listSilentLines(step.content) : [];

  if (silent.length > 0 && !countFailure) {
    return;
  }

  await prisma.step.updateMany({
    data: silent.length === 0 ? { clipsOwedAt: null } : { clipFailures: owed.clipFailures + 1 },
    where: { clipFailures: owed.clipFailures, clipsOwedAt: owed.clipsOwedAt, id: owed.id },
  });
}

/**
 * Internal workflow bridge, after a run voiced the lesson's lines: clears what each screen owes once
 * its lines have clips, or counts the run as failed when `countFailure`, since a run cut short by an
 * outage says nothing about the lines. It changes only the debt the run read, so a retry counts the
 * failure once and a screen rewritten since stays owed.
 */
export async function settleLessonClips({
  countFailure,
  lessonId,
  steps,
}: {
  countFailure: boolean;
  lessonId: string;
  steps: readonly OwedClipStep[];
}): Promise<void> {
  const owedNow = await readOwedSteps(lessonId);
  const current = new Map(owedNow.map((step) => [step.id, step]));

  await Promise.all(
    steps.map((owed) => settleStep({ countFailure, owed, step: current.get(owed.id) })),
  );
}
