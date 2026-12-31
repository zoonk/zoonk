import "server-only";
import { type Goal, type Mistake, asc, jsonAt } from "@zoonk/db";
import { getString } from "@zoonk/utils/json";
import { getStartOfLocalDay } from "@zoonk/utils/time-zone";
import {
  type GoalPlan,
  getMistakeSkillIds,
  loadGoalPlan,
} from "../../learner/_utils/goal-skill-graph";
import { hasSpokenAllowance } from "../../mistakes/_utils/spoken-allowance";
import { goalMistakesOf, openVisibleMistakeWhere } from "../../mistakes/_utils/visible-mistake";
import { selectMistakesToPractice } from "../../mistakes/mistake-drills";
import { getReplayMinutes } from "../../mistakes/mistake-practice-eligibility";
import { type MistakeReplay, loadMistakeReplays } from "../../mistakes/mistake-replay";
import { getMistakeQuestionKey } from "../../mistakes/mistake-replay-identity";
import { toIsoDate } from "../../plans/path/plan-date";
import { toMinutes } from "../../sessions/block-minutes";
import { readBlockPayload, toBlockPayload } from "../../sessions/block-payload";
import { countPracticedMistakes } from "../../sessions/missions/practice-mistakes";
import { QUESTION_CAP } from "../../sessions/question-cap";
import { getMistakesKey } from "../day-keys";
import { type GoalStop } from "../goal-next-contract";
import { hadEasyRoundToday } from "./easy-round";
import { type ActiveBlock, type PathFacts, type StopClient } from "./path-facts";
import { type StopBlockData } from "./stop-block-plan";
import { toMistakesStop } from "./stop-view";

type Eligible = Mistake & { replay: MistakeReplay };

type MistakesDay = { client: StopClient; facts: Pick<PathFacts, "timeZone" | "today">; goal: Goal };

/** What picks the day's mistakes, read before the learner's lock so the pick under it waits on nothing else. */
export type MistakesInputs = { canSpeak: () => Promise<boolean>; skillIds: string[] };

async function loadMistakesInputs({
  goal,
  readPlan,
}: {
  goal: Goal;
  readPlan?: () => Promise<GoalPlan>;
}): Promise<MistakesInputs> {
  const plan = await (readPlan ? readPlan() : loadGoalPlan(goal.id));

  return {
    canSpeak: () => hasSpokenAllowance(goal.userId),
    skillIds: getMistakeSkillIds(plan.skills),
  };
}

/** For a start: the speaking allowance is read now, so the pick under the learner's lock reads nothing outside it. */
export async function loadStartMistakesInputs(goal: Goal): Promise<MistakesInputs> {
  const inputs = await loadMistakesInputs({ goal });
  const canSpeak = await inputs.canSpeak();

  return { ...inputs, canSpeak: () => Promise.resolve(canSpeak) };
}

/** The goal's mistakes run under way, whichever day it began on. */
export function findActiveMistakes({ active }: Pick<PathFacts, "active">): ActiveBlock | null {
  return (
    active.find(({ kind, payload }) => kind === "practice" && payload.mistakeIds.length > 0) ?? null
  );
}

/**
 * Whether the learner had their mistakes for the day: the session was started or skipped today, one
 * from an earlier day was finished today, or as many were practiced in the notebook.
 */
async function hadMistakesToday({ client, facts, goal }: MistakesDay): Promise<boolean> {
  const [day, finished, practiced] = await Promise.all([
    client.query.studySessions.findFirst({
      columns: { mistakesClaimedAt: true },
      where: { goalId: goal.id, localDate: { eq: facts.today }, userId: goal.userId },
    }),
    client.query.studySessionBlocks.findMany({
      columns: { payload: true },
      where: {
        finishedOn: { eq: facts.today },
        kind: "practice",
        session: { goalId: goal.id },
        status: "completed",
      },
    }),
    countPracticedMistakes({ client, goal, localDate: facts.today }),
  ]);

  return (
    Boolean(day?.mistakesClaimedAt) ||
    finished.some((block) => readBlockPayload(block).mistakeIds.length > 0) ||
    practiced >= QUESTION_CAP
  );
}

/** Before the goal's first finished lesson, nothing of its own was missed. */
async function hasFinishedLesson({ client, goal }: MistakesDay): Promise<boolean> {
  const lesson = await client.query.studySessionBlocks.findFirst({
    columns: { id: true },
    where: { kind: "learn", session: { goalId: goal.id }, status: "completed" },
  });

  return Boolean(lesson);
}

function isSpoken({ replay }: Eligible): boolean {
  return replay.kind === "lesson" && replay.lesson.step.kind === "spokenAnswer";
}

/**
 * The goal's own open mistakes the learner can fix today, oldest first: missed on its topics since it
 * began and before today, never answered in another goal, with the question they missed still there
 * to ask. A spoken one needs the allowance to grade it, and one another run already holds is left to
 * it.
 */
async function loadAskableMistakes({
  client,
  facts,
  goal,
  inputs,
}: MistakesDay & { inputs: MistakesInputs }): Promise<Eligible[]> {
  const [mistakes, held] = await Promise.all([
    client.query.mistakes.findMany({
      orderBy: (row) => [asc(row.missedAt), asc(row.id)],
      where: {
        ...openVisibleMistakeWhere,
        ...goalMistakesOf(goal, inputs.skillIds),
        NOT: { attempt: { studySession: { goalId: { ne: goal.id } } } },
        missedAt: {
          gte: goal.createdAt,
          lt: getStartOfLocalDay({ localDate: facts.today, timeZone: facts.timeZone }),
        },
      },
    }),
    client.query.studySessionBlocks.findMany({
      columns: { payload: true },
      where: { kind: "practice", session: { userId: goal.userId }, status: "active" },
    }),
  ]);

  const reserved = new Set(held.flatMap((block) => readBlockPayload(block).mistakeIds));
  const free = mistakes.filter((mistake) => !reserved.has(mistake.id));

  if (free.length < QUESTION_CAP) {
    return [];
  }

  const replays = await loadMistakeReplays({ mistakes: free, tx: client, userId: goal.userId });

  const playable = free.flatMap((mistake) => {
    const replay = replays.get(mistake.id);
    return replay ? [{ ...mistake, replay }] : [];
  });

  const silent = playable.some((mistake) => isSpoken(mistake)) && !(await inputs.canSpeak());
  return silent ? playable.filter((mistake) => !isSpoken(mistake)) : playable;
}

/**
 * The day's ten mistakes, one per topic first, with the questions on one passage asked one after
 * another. A question missed twice is one. Null when the goal had its mistakes today, or while
 * fewer than ten can be asked: what's there waits for the day it makes a session.
 */
export async function pickDailyMistakes(
  day: MistakesDay & { inputs: MistakesInputs },
): Promise<Eligible[] | null> {
  const [had, studied] = await Promise.all([hadMistakesToday(day), hasFinishedLesson(day)]);

  if (had || !studied) {
    return null;
  }

  const askable = await loadAskableMistakes(day);
  const byQuestion = new Map<string, Eligible>();

  for (const mistake of askable) {
    const key = getMistakeQuestionKey(mistake.replay);
    byQuestion.set(key, byQuestion.get(key) ?? mistake);
  }

  if (byQuestion.size < QUESTION_CAP) {
    return null;
  }

  const picked = selectMistakesToPractice({
    limit: QUESTION_CAP,
    mistakes: [...byQuestion.values()],
  });

  const passages = Map.groupBy(picked, ({ id, replay }) =>
    replay.kind === "item" && replay.item.set ? replay.item.set.id : id,
  );

  return [...passages.values()].flat();
}

export function toMistakesBlock(picked: readonly Eligible[]): StopBlockData {
  const minutes = picked.reduce((sum, { replay }) => sum + getReplayMinutes(replay), 0);

  return {
    canDo: null,
    estimatedMinutes: toMinutes(minutes),
    kind: "practice",
    lessonId: null,
    payload: toBlockPayload({ mistakeIds: picked.map((mistake) => mistake.id) }),
  };
}

/** How many of a run's mistakes it already asked, on whatever day. */
async function countServed({
  block,
  client,
  goal,
}: {
  block: Pick<ActiveBlock, "id" | "payload">;
  client: StopClient;
  goal: Goal;
}): Promise<number> {
  const answers = await client.query.attempts.findMany({
    columns: { answer: true },
    where: {
      RAW: (row) => jsonAt(row.answer, ["practiceBlockId"]).eq(block.id),
      studySessionId: { isNull: true },
      userId: goal.userId,
    },
  });

  const served = new Set([
    ...answers.flatMap(({ answer }) => getString(answer, "practiceMistakeId") ?? []),
    ...block.payload.uncheckedMistakeIds,
  ]);

  return block.payload.mistakeIds.filter((id) => served.has(id)).length;
}

/**
 * The goal's mistakes for its local day: the run under way, else the day's session when ten can be
 * asked. It writes nothing.
 */
export async function loadDailyMistakes({
  client,
  facts,
  goal,
  readPlan,
}: {
  client: StopClient;
  facts: PathFacts;
  goal: Goal;
  readPlan?: () => Promise<GoalPlan>;
}): Promise<GoalStop | null> {
  const key = getMistakesKey(toIsoDate(facts.today));
  const block = findActiveMistakes(facts);

  if (block) {
    const answered = await countServed({ block, client, goal });
    return toMistakesStop({ answered, block, key, questions: block.payload.mistakeIds.length });
  }

  if (await hadEasyRoundToday({ client, facts, goal })) {
    return null;
  }

  const inputs = await loadMistakesInputs({ goal, readPlan });
  const picked = await pickDailyMistakes({ client, facts, goal, inputs });

  return picked && toMistakesStop({ answered: 0, block: null, key, questions: picked.length });
}
