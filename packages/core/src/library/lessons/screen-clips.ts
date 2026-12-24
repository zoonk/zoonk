import "server-only";
import { type Filter, and, prisma, related } from "@zoonk/db";
import { getReadingScripts, inReadingScript } from "@zoonk/utils/reading-script";
import { listUnvoicedTexts } from "../../audio/shared-speech-clips";
import { replyContentSchema } from "../steps/contract/language-exercises";

/** A screen whose lines every voice failed this many runs stays silent until a learner taps one. */
const CLIP_FAILURES = 3;

const LESSONS_PER_SWEEP = 200;

/** A learner reading the language in another script taps the line as they read it. */
function inEveryScript({ language, text }: { language: string; text: string }): string[] {
  const scripts = getReadingScripts(language);

  return scripts.length === 0
    ? [text]
    : scripts.map((script) => inReadingScript({ language, script, text }));
}

/** Every write of a screen's content spreads this, so lines learners can hear get voiced ahead. */
export function owedClipsData(content: unknown): {
  clipFailures: number;
  clipsOwedAt: Date | null;
} {
  return {
    clipFailures: 0,
    clipsOwedAt: replyContentSchema.safeParse(content).success ? new Date() : null,
  };
}

/** A private lesson's lines are voiced only when its learner taps one, so none is stored unasked. */
const owesClips: Filter<"Step"> = (step) =>
  and(
    step.clipFailures.lt(CLIP_FAILURES),
    step.clipsOwedAt.isNotNull(),
    step.lesson.some((lesson) => lesson.ownerId.isNull()),
    step.retiredAt.isNull(),
  );

/** Internal bridge for the daily sweep: lessons with a screen whose lines are still owed, newest first. */
export async function listLessonsOwingClips(): Promise<string[]> {
  const lessons = await prisma.orm.public.Step.where(owesClips)
    .groupBy("lessonId")
    .orderBy((step) => step.lessonId.desc())
    .limit(LESSONS_PER_SWEEP)
    .aggregate((steps) => ({ owed: steps.count() }));

  return lessons.map((lesson) => lesson.lessonId);
}

export type OwedClipStep = { clipFailures: number; clipsOwedAt: Date; id: string };

type OwedStepRow = OwedClipStep & { content: unknown; lesson: { targetLanguage: string | null } };

async function readOwedSteps(lessonId: string): Promise<OwedStepRow[]> {
  const steps = await prisma.orm.public.Step.where(owesClips)
    .where({ lessonId })
    .select("clipFailures", "clipsOwedAt", "content", "id")
    .include("lesson", (lesson) => lesson.select("targetLanguage"))
    .all();

  return steps.flatMap(({ clipsOwedAt, lesson, ...step }) =>
    clipsOwedAt ? [{ ...step, clipsOwedAt, lesson: related(lesson) }] : [],
  );
}

async function listSilentLines({
  content,
  lesson,
}: OwedStepRow): Promise<{ language: string; text: string }[]> {
  const { targetLanguage: language } = lesson;
  const parsed = replyContentSchema.safeParse(content);

  const latest = parsed.success ? parsed.data.thread.at(-1) : null;

  if (!language || latest?.speaker !== "them") {
    return [];
  }

  const texts = inEveryScript({ language, text: latest.text });
  const silent = await listUnvoicedTexts({ language, texts });
  return silent.map((text) => ({ language, text }));
}

/** Internal workflow bridge: the lesson's screens that owe clips, and each line still silent once. */
export async function findOwedLessonClips(
  lessonId: string,
): Promise<{ lines: { language: string; text: string }[]; steps: OwedClipStep[] }> {
  const steps = await readOwedSteps(lessonId);
  const silent = await Promise.all(steps.map((step) => listSilentLines(step)));
  const lines = new Map(silent.flat().map((line) => [`${line.language}\n${line.text}`, line]));

  return {
    lines: [...lines.values()],
    steps: steps.map(({ content: _content, lesson: _lesson, ...step }) => step),
  };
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
  const silent = step ? await listSilentLines(step) : [];

  if (silent.length > 0 && !countFailure) {
    return;
  }

  await prisma.orm.public.Step.where({
    clipFailures: owed.clipFailures,
    clipsOwedAt: owed.clipsOwedAt,
    id: owed.id,
  }).updateAndCount(
    silent.length === 0 ? { clipsOwedAt: null } : { clipFailures: owed.clipFailures + 1 },
  );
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
