import "server-only";
import { type Goal, asc, db, jsonAt } from "@zoonk/db";
import { countWords } from "@zoonk/utils/string";
import { withoutSkippedSteps } from "../../language/activities/language-activities";
import { getStepLine } from "../../lesson-player/_utils/step-line";
import { type PlayableLibraryStep } from "../../lesson-player/playable-lesson";
import { CURRENT_STEPS } from "../../library/lessons/lesson-versions";
import { type LessonScreen, loadLessonScreens } from "../../mistakes/load-lesson-screens";
import {
  type BlockPayload,
  type LessonQuestion,
  toBlockPayload,
} from "../../sessions/block-payload";
import { type ReachedScreens, isScreenMet, loadLessonQuestions } from "./language-review";
import { loadReachedScreenIds } from "./lesson-stop-progress";
import { type ActiveBlock, type PathFacts, type StopClient } from "./path-facts";
import { takePlaces } from "./review-screens";

const EASY_ROUND_KEY = "easyRound:";

/** Short on purpose: it's a breath before anything new, not a Review. */
const ROUND_QUESTIONS = 7;
const MIN_QUESTIONS = 4;

/** Enough to fill the round, the lessons nearest to where the learner is first. */
const ROUND_LESSONS = 3;

export type EasyRound = NonNullable<PathFacts["settings"]["easyRound"]>;

export function getEasyRoundKey({ id }: Pick<EasyRound, "id">): string {
  return `${EASY_ROUND_KEY}${id}`;
}

export function isEasyRoundKey(key: string): boolean {
  return key.startsWith(EASY_ROUND_KEY);
}

/** The round a stop key names, while it's the one the learner's plan holds. */
export function findEasyRound({
  settings,
  stopKey,
}: Pick<PathFacts, "settings"> & { stopKey: string }): EasyRound | null {
  const round = settings.easyRound;
  return round && getEasyRoundKey(round) === stopKey ? round : null;
}

export function findEasyRoundBlock({
  active,
  round,
}: Pick<PathFacts, "active"> & { round: EasyRound }): ActiveBlock | null {
  return active.find(({ payload }) => payload.easyRoundId === round.id) ?? null;
}

/** Finished or skipped: it comes once. */
export async function isEasyRoundOver({
  client,
  goalId,
  round,
}: {
  client: StopClient;
  goalId: string;
  round: EasyRound;
}): Promise<boolean> {
  const block = await client.query.studySessionBlocks.findFirst({
    columns: { id: true },
    where: {
      RAW: (row) => jsonAt(row.payload, ["easyRoundId"]).eq(round.id),
      session: { goalId },
      status: { ne: "active" },
    },
  });

  return block !== undefined;
}

/**
 * Whether the round was today's, finished or skipped: a learner who just said it's too hard is asked
 * for nothing more that day.
 */
export async function hadEasyRoundToday({
  client,
  facts: { settings, today },
  goal,
}: {
  client: StopClient;
  facts: Pick<PathFacts, "settings" | "today">;
  goal: Pick<Goal, "id">;
}): Promise<boolean> {
  const round = settings.easyRound;

  if (!round) {
    return false;
  }

  const block = await client.query.studySessionBlocks.findFirst({
    columns: { id: true },
    where: {
      OR: [{ finishedOn: { eq: today } }, { session: { localDate: { eq: today } } }],
      RAW: (row) => jsonAt(row.payload, ["easyRoundId"]).eq(round.id),
      session: { goalId: goal.id },
      status: { ne: "active" },
    },
  });

  return block !== undefined;
}

/** The screens that only ask to recognize a line or to repeat one in view, the liveliest first. */
const EASY_KINDS = ["listening", "spokenAnswer", "fillBlank", "translation"] as const;

type EasyScreen = LessonScreen & { line: string };

/**
 * Turns through the kinds, the shortest line of each first, so no line comes twice, nor a kind
 * twice in a row unless that leaves too little: a learner who turned speaking off mostly has lines
 * to hear.
 */
function pickEasyScreens(screens: readonly EasyScreen[]): EasyScreen[] {
  const kinds = EASY_KINDS.map((kind) =>
    screens
      .filter(
        ({ lesson, line }, index) =>
          lesson.step.kind === kind && screens.findIndex((other) => other.line === line) === index,
      )
      .toSorted((a, b) => countWords(a.line) - countWords(b.line)),
  ).filter((ofKind) => ofKind.length > 0);

  const turns = Array.from({ length: ROUND_QUESTIONS }, (_, turn) =>
    kinds.flatMap((ofKind) => ofKind[turn] ?? []),
  ).flat();

  const varied = turns.filter(
    (screen, index) => screen.lesson.step.kind !== turns[index - 1]?.lesson.step.kind,
  );

  return (varied.length < MIN_QUESTIONS ? turns : varied).slice(0, ROUND_QUESTIONS);
}

async function loadEasyScreens({
  lessonIds,
  reached,
  skippedActivities,
  userId,
}: Pick<PathFacts["settings"], "skippedActivities"> & {
  lessonIds: readonly string[];
  reached: ReachedScreens | null;
  userId: string;
}): Promise<EasyScreen[]> {
  const steps = await db.query.steps.findMany({
    columns: { id: true, kind: true, lessonId: true },
    orderBy: (row) => [asc(row.lessonId), asc(row.position)],
    where: { kind: { in: [...EASY_KINDS] }, lessonId: { in: [...lessonIds] }, ...CURRENT_STEPS },
  });

  const met = withoutSkippedSteps({ activities: skippedActivities, steps }).filter((step) =>
    isScreenMet({ reached, step }),
  );

  const screens = await loadLessonScreens({ stepIds: met.map((step) => step.id), userId });

  return pickEasyScreens(
    met.flatMap(({ id }) => {
      const { lesson, skillId = null } = screens.get(id) ?? {};
      const line = lesson && getStepLine(lesson.step);

      return line
        ? [{ lesson: { ...lesson, step: withLineInView(lesson.step) }, line, skillId }]
        : [];
    }),
  );
}

function withLineInView(step: PlayableLibraryStep): PlayableLibraryStep {
  if (step.kind !== "spokenAnswer") {
    return step;
  }

  const { fromMemory: _fromMemory, ...shown } = step;
  return shown;
}

type RoundContent = { questions: LessonQuestion[]; screens: EasyScreen[] };

/**
 * Lessons are nearest first. A chapter that has just begun holds too little, so a round it can't
 * fill looks further back.
 */
async function fillRound({
  finished,
  goal,
  length,
  reached,
  skippedActivities,
}: Pick<PathFacts["settings"], "skippedActivities"> & {
  finished: readonly string[];
  goal: Goal;
  length: number;
  reached: ReachedScreens | null;
}): Promise<RoundContent | null> {
  const lessonIds = [...(reached ? [reached.lessonId] : []), ...finished.slice(0, length)];

  if (lessonIds.length === 0) {
    return null;
  }

  const [questions, screens] = await Promise.all([
    loadLessonQuestions({ count: ROUND_QUESTIONS, goal, lessonIds, reached, seed: goal.id }),
    loadEasyScreens({ lessonIds, reached, skippedActivities, userId: goal.userId }),
  ]);

  const count = Math.min(questions.length, screens.length);

  if (count >= MIN_QUESTIONS) {
    return { questions: questions.slice(0, count), screens: screens.slice(0, count) };
  }

  return length < finished.length
    ? fillRound({ finished, goal, length: length + ROUND_LESSONS, reached, skippedActivities })
    : null;
}

/**
 * Only recognizing and repeating what the learner has met: the lessons they finished before the
 * next one, and the screens they reached in that one. No model call, and nothing new. Null when
 * that's too little.
 */
export async function buildEasyRound({
  client = db,
  goal,
  items,
  now,
  settings,
}: Pick<PathFacts, "items" | "settings"> & {
  client?: StopClient;
  goal: Goal;
  now: Date;
}): Promise<RoundContent | null> {
  const next = items.find((item) => item.status === "todo" && item.lessonId);
  const openId = next?.lessonId;

  const finished = items
    .slice(0, next && items.indexOf(next))
    .flatMap((item) => (item.status === "done" && item.lessonId ? [item.lessonId] : []));

  const stepIds = openId
    ? await loadReachedScreenIds({ client, facts: { settings }, goal, lessonId: openId, now })
    : null;

  return fillRound({
    finished: finished.toReversed(),
    goal,
    length: ROUND_LESSONS,
    reached: openId && stepIds?.size ? { lessonId: openId, stepIds } : null,
    skippedActivities: settings.skippedActivities,
  });
}

export function toEasyRoundPayload({
  content: { questions, screens },
  round,
}: {
  content: RoundContent;
  round: EasyRound;
}): BlockPayload {
  return toBlockPayload({
    easyRoundId: round.id,
    itemIds: questions.map((question) => question.id),
    lessonQuestions: questions,
    screens: takePlaces(
      questions.map((question) => question.id),
      screens.map(({ lesson, skillId }) => ({ lesson, skillId })),
    ),
    skillIds: [...new Set(questions.map((question) => question.skillId))],
    title: round.title,
  });
}
