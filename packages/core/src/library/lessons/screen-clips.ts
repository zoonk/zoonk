import "server-only";
import { type Filter, type Lesson, db, desc, matching, tables } from "@zoonk/db";
import { getReadingScripts, inReadingScript } from "@zoonk/utils/reading-script";
import { listUnvoicedTexts } from "../../audio/shared-speech-clips";
import { findTextReadingKey } from "../language/_utils/many-read-words";
import { toPrivateTo } from "../private-to";
import { replyContentSchema } from "../steps/contract/language-exercises";
import { listCountLines, listHeardLines } from "./heard/heard-lines";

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
    clipsOwedAt:
      replyContentSchema.safeParse(content).success || listHeardLines(content).length > 0
        ? new Date()
        : null,
  };
}

/** A learner's own lesson is voiced only when they tap a line, so none is stored unasked. */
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

type OwedStepRow = OwedClipStep & {
  content: unknown;
  lesson: Pick<Lesson, "language" | "organizationId" | "ownerId" | "targetLanguage" | "visibility">;
};

/** What decides a line's language, and who alone may hear it. */
const LESSON_OF_CLIP = {
  language: true,
  organizationId: true,
  ownerId: true,
  targetLanguage: true,
  visibility: true,
} as const;

export type SilentLine = {
  language: string;
  /** Whoever hears it can't read it, so nothing but its own words will do. */
  mustSayText: boolean;
  /** With `romanization`, only on a line whose spelling can be said more than one way. */
  readingKey?: string;
  romanization?: string;
  teamId: string | null;
  text: string;
};

async function readOwedSteps(lessonId: string): Promise<OwedStepRow[]> {
  const steps = await db.query.steps.findMany({
    columns: { clipFailures: true, clipsOwedAt: true, content: true, id: true },
    where: { ...owesClips, lessonId },
    with: { lesson: { columns: LESSON_OF_CLIP } },
  });

  return steps.flatMap(({ clipsOwedAt, ...step }) =>
    clipsOwedAt ? [{ ...step, clipsOwedAt }] : [],
  );
}

/** What a screen for children who don't read yet says, in the lesson's own language. */
async function listSilentHeardLines({
  content,
  lesson,
}: Pick<OwedStepRow, "content" | "lesson">): Promise<SilentLine[]> {
  const { language } = lesson;
  const { teamId } = toPrivateTo(lesson);

  const texts = await listUnvoicedTexts({
    language,
    teamId,
    texts: [...listHeardLines(content), ...listCountLines({ content, language })],
  });

  return texts.map((text) => ({ language, mustSayText: true, teamId, text }));
}

async function listSilentReplyLines({ content, lesson }: OwedStepRow): Promise<SilentLine[]> {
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
    mustSayText: false,
    ...(readingKey && romanization ? { readingKey, romanization } : {}),
    teamId: null,
    text,
  }));
}

async function listSilentLines(step: OwedStepRow): Promise<SilentLine[]> {
  const lines = await Promise.all([listSilentHeardLines(step), listSilentReplyLines(step)]);
  return lines.flat();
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

/** Whether every line a lesson for children who don't read yet says has its clip. */
export async function isLessonVoiced(lessonId: string): Promise<boolean> {
  const steps = await db.query.steps.findMany({
    columns: { content: true },
    where: { lessonId, retiredAt: { isNull: true }, staged: false },
    with: { lesson: { columns: LESSON_OF_CLIP } },
  });

  const silent = await Promise.all(steps.map((step) => listSilentHeardLines(step)));
  return silent.flat().length === 0;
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
