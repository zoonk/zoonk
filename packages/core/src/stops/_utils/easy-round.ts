import "server-only";
import { type Goal, asc, db, jsonAt } from "@zoonk/db";
import { countWords } from "@zoonk/utils/string";
import { findPlayableStepRows, getAnswerSkillId } from "../../lesson-player/_utils/lesson-rows";
import { type PlayableLibraryStep } from "../../lesson-player/playable-lesson";
import { CURRENT_STEPS } from "../../library/lessons/lesson-versions";
import { type MistakeLessonReplay, loadLessonReplays } from "../../mistakes/mistake-replay";
import { fillBlankSentence } from "../../player/contracts/check-answer";
import {
  type BlockPayload,
  type BlockScreen,
  type LessonQuestion,
  toBlockPayload,
} from "../../sessions/block-payload";
import { loadLessonQuestions } from "./language-review";
import { type ActiveBlock, type PathFacts, type StopClient } from "./path-facts";

const EASY_ROUND_KEY = "easyRound:";

/** Short on purpose: it's a breath before anything new, not a Review. */
const ROUND_QUESTIONS = 7;
const MIN_QUESTIONS = 4;

/** Enough of the chapter to fill the round, the lessons nearest to where the learner is first. */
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

/** The screens that only ask to recognize a line or to repeat one in view, the liveliest first. */
const EASY_KINDS = ["listening", "spokenAnswer", "fillBlank", "translation"] as const;

type EasyScreen = Omit<BlockScreen, "itemId"> & { line: string };

function readEasyLine({ step }: MistakeLessonReplay): string {
  if (step.kind === "spokenAnswer") {
    return step.content.targetText;
  }

  if (!("exercise" in step)) {
    return "";
  }

  const { content, sentence, word } = step.exercise;

  return "template" in content
    ? fillBlankSentence(content.template, content.answers)
    : (sentence?.sentence ?? word?.word ?? "");
}

/** Turns through the kinds, the shortest line of each first, so no kind or line comes twice in a row. */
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

  return turns
    .filter((screen, index) => screen.lesson.step.kind !== turns[index - 1]?.lesson.step.kind)
    .slice(0, ROUND_QUESTIONS);
}

async function loadEasyScreens({
  lessonIds,
  userId,
}: {
  lessonIds: readonly string[];
  userId: string;
}): Promise<EasyScreen[]> {
  const steps = await db.query.steps.findMany({
    columns: { id: true },
    orderBy: (row) => [asc(row.position)],
    where: { kind: { in: [...EASY_KINDS] }, lessonId: { in: [...lessonIds] }, ...CURRENT_STEPS },
  });

  const rows = await findPlayableStepRows({ stepIds: steps.map((step) => step.id), userId });
  const replays = await loadLessonReplays(rows);

  return pickEasyScreens(
    rows.flatMap(({ id, lesson: { skills } }) => {
      const lesson = replays.get(id)?.[0];

      return lesson
        ? [
            {
              lesson: { ...lesson, step: withLineInView(lesson.step) },
              line: readEasyLine(lesson),
              skillId: getAnswerSkillId({
                lessonSkillIds: skills.map((skill) => skill.skillId),
                stepSkillId: lesson.step.skillId,
              }),
            },
          ]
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
 * Only recognizing and repeating what the chapter's written lessons already show, the ones the
 * learner has done or is in first. No model call, and nothing new. Null when they hold too little.
 * Apps that can't show a lesson's screen in a question's place ask the question.
 */
export async function buildEasyRound({
  goal,
  items,
  round,
}: Pick<PathFacts, "items"> & {
  goal: Goal;
  round: Pick<EasyRound, "chapterId">;
}): Promise<RoundContent | null> {
  const lessons = items.filter((item) => item.chapterId === round.chapterId && item.lessonId);
  const next = lessons.findIndex((item) => item.status === "todo");
  const met = next === -1 ? lessons : lessons.slice(0, next + 1);
  const lessonIds = met.slice(-ROUND_LESSONS).flatMap((item) => item.lessonId ?? []);

  if (lessonIds.length === 0) {
    return null;
  }

  const [questions, screens] = await Promise.all([
    loadLessonQuestions({ count: ROUND_QUESTIONS, goal, lessonIds, seed: goal.id }),
    loadEasyScreens({ lessonIds, userId: goal.userId }),
  ]);

  const length = Math.min(questions.length, screens.length);

  return length >= MIN_QUESTIONS
    ? { questions: questions.slice(0, length), screens: screens.slice(0, length) }
    : null;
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
    screens: questions.flatMap(({ id: itemId }, index) => {
      const screen = screens[index];
      return screen ? [{ itemId, lesson: screen.lesson, skillId: screen.skillId }] : [];
    }),
    skillIds: [...new Set(questions.map((question) => question.skillId))],
    title: round.title,
  });
}
