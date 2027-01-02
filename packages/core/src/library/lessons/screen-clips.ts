import "server-only";
import { type Filter, db, desc, matching, tables } from "@zoonk/db";
import { getReadingScripts, inReadingScript } from "@zoonk/utils/reading-script";
import { listUnvoicedTexts } from "../../audio/shared-speech-clips";
import { findTextReadingKey } from "../language/_utils/many-read-words";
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
const owesClips = {
  clipFailures: { lt: CLIP_FAILURES },
  clipsOwedAt: { isNotNull: true },
  lesson: { ownerId: { isNull: true } },
  retiredAt: { isNull: true },
} satisfies Filter<"steps">;

/** Internal bridge for the daily sweep: lessons with a screen whose lines are still owed, newest first. */
export async function listLessonsOwingClips(): Promise<string[]> {
  const lessons = await db
    .selectDistinct({ lessonId: tables.steps.lessonId })
    .from(tables.steps)
    .where(matching.steps(owesClips))
    .orderBy(desc(tables.steps.lessonId))
    .limit(LESSONS_PER_SWEEP);

  return lessons.map((lesson) => lesson.lessonId);
}

export type OwedClipStep = { clipFailures: number; clipsOwedAt: Date; id: string };

type OwedStepRow = OwedClipStep & { content: unknown; lesson: { targetLanguage: string | null } };

async function readOwedSteps(lessonId: string): Promise<OwedStepRow[]> {
  const steps = await db.query.steps.findMany({
    columns: { clipFailures: true, clipsOwedAt: true, content: true, id: true },
    where: { ...owesClips, lessonId },
    with: { lesson: { columns: { targetLanguage: true } } },
  });

  return steps.flatMap(({ clipsOwedAt, ...step }) =>
    clipsOwedAt ? [{ ...step, clipsOwedAt }] : [],
  );
}

/** `romanization` and its key only on a line whose spelling can be said more than one way. */
type SilentLine = { language: string; readingKey?: string; romanization?: string; text: string };

async function listSilentLines({ content, lesson }: OwedStepRow): Promise<SilentLine[]> {
  const { targetLanguage: language } = lesson;
  const parsed = replyContentSchema.safeParse(content);

  const latest = parsed.success ? parsed.data.thread.at(-1) : null;

  if (!language || latest?.speaker !== "them") {
    return [];
  }

  const { romanization, text: line } = latest;

  const readingKey = romanization ? await findTextReadingKey({ language, line, romanization }) : "";

  const texts = inEveryScript({ language, text: line });
  const silent = await listUnvoicedTexts({ language, readingKey, texts });

  return silent.map((text) => ({
    language,
    ...(readingKey && romanization ? { readingKey, romanization } : {}),
    text,
  }));
}

/** Internal workflow bridge: the lesson's screens that owe clips, and each line still silent once. */
export async function findOwedLessonClips(
  lessonId: string,
): Promise<{ lines: SilentLine[]; steps: OwedClipStep[] }> {
  const steps = await readOwedSteps(lessonId);
  const silent = await Promise.all(steps.map((step) => listSilentLines(step)));

  const lines = new Map(
    silent.flat().map((line) => [`${line.language}\n${line.readingKey}\n${line.text}`, line]),
  );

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

  await db
    .update(tables.steps)
    .set(silent.length === 0 ? { clipsOwedAt: null } : { clipFailures: owed.clipFailures + 1 })
    .where(
      matching.steps({
        clipFailures: owed.clipFailures,
        clipsOwedAt: { eq: owed.clipsOwedAt },
        id: owed.id,
      }),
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
