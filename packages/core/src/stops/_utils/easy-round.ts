import "server-only";
import { type Goal, asc, db, jsonAt } from "@zoonk/db";
import { z } from "zod";
import { asStoredJson } from "../../_utils/stored-json";
import { findPlayableStepRows, getAnswerSkillId } from "../../lesson-player/_utils/lesson-rows";
import { CURRENT_STEPS } from "../../library/lessons/lesson-versions";
import { type MistakeLessonReplay, loadLessonReplays } from "../../mistakes/mistake-replay";
import {
  type BlockPayload,
  type LessonQuestion,
  type SayItLesson,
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

function isSpoken(lesson: MistakeLessonReplay): lesson is SayItLesson {
  return lesson.step.kind === "spokenAnswer";
}

/** The shortest line the chapter has the learner say, to repeat once they've recognized its words. */
async function findLineToRepeat({
  lessonIds,
  userId,
}: {
  lessonIds: readonly string[];
  userId: string;
}): Promise<{ lesson: SayItLesson; skillId: string } | null> {
  const steps = await db.query.steps.findMany({
    columns: { id: true },
    orderBy: (row) => [asc(row.position)],
    where: { kind: "spokenAnswer", lessonId: { in: [...lessonIds] }, ...CURRENT_STEPS },
  });

  const rows = await findPlayableStepRows({ stepIds: steps.map((step) => step.id), userId });
  const replays = await loadLessonReplays(rows);

  const lines = rows.flatMap(({ id, lesson }) => {
    const replay = replays.get(id)?.[0];

    const skillId = getAnswerSkillId({
      lessonSkillIds: lesson.skills.map((skill) => skill.skillId),
      stepSkillId: replay?.step.skillId ?? null,
    });

    return replay && isSpoken(replay) && skillId ? [{ lesson: replay, skillId }] : [];
  });

  const [shortest] = lines.toSorted(
    (a, b) => a.lesson.step.content.targetText.length - b.lesson.step.content.targetText.length,
  );

  return shortest ?? null;
}

type RoundContent = {
  questions: LessonQuestion[];
  repeat: Awaited<ReturnType<typeof findLineToRepeat>>;
};

/**
 * Only recognizing and repeating what the chapter's written lessons already show, the ones the
 * learner has done or is in first. No model call, and nothing new. Null when they hold too little.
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

  const [questions, repeat] = await Promise.all([
    loadLessonQuestions({ count: ROUND_QUESTIONS, goal, lessonIds, seed: goal.id }),
    findLineToRepeat({ lessonIds, userId: goal.userId }),
  ]);

  return questions.length >= MIN_QUESTIONS ? { questions, repeat } : null;
}

/** The line takes the place of the last question, which a learner who can't speak now gets instead. */
export function toEasyRoundPayload({
  content: { questions, repeat },
  round,
}: {
  content: RoundContent;
  round: EasyRound;
}): BlockPayload {
  const last = questions.at(-1);

  return toBlockPayload({
    easyRoundId: round.id,
    itemIds: questions.map((question) => question.id),
    lessonQuestions: questions,
    ...(repeat &&
      last && {
        sayIt: {
          lesson: z.json().parse(asStoredJson(repeat.lesson)),
          replacesItemIds: [last.id],
          skillId: repeat.skillId,
          source: "due",
        },
      }),
    skillIds: [...new Set(questions.map((question) => question.skillId))],
    title: round.title,
  });
}
