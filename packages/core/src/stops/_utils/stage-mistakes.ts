import "server-only";
import {
  type Goal,
  type Mistake,
  and,
  jsonAt,
  not,
  or,
  param,
  preparedRead,
  prisma,
} from "@zoonk/db";
import { getStartOfLocalDay } from "@zoonk/utils/time-zone";
import {
  type GoalPlan,
  getMistakeSkillIds,
  loadGoalPlan,
} from "../../learner/_utils/goal-skill-graph";
import { readPracticeMistakeId } from "../../mistakes/_utils/practice-claim";
import { hasSpokenAllowance } from "../../mistakes/_utils/spoken-allowance";
import { mistakesOf, openVisibleMistakeWhere } from "../../mistakes/_utils/visible-mistake";
import { selectMistakesToPractice } from "../../mistakes/mistake-drills";
import { getReplayMinutes } from "../../mistakes/mistake-practice-eligibility";
import { type MistakeReplay, loadMistakeReplays } from "../../mistakes/mistake-replay";
import { getMistakeQuestionKey } from "../../mistakes/mistake-replay-identity";
import { toMinutes } from "../../sessions/block-minutes";
import { readBlockPayload, toBlockPayload } from "../../sessions/block-payload";
import { QUESTION_CAP } from "../../sessions/question-cap";
import { type GoalStop } from "../goal-next-contract";
import { type CurrentBlock, findCurrentBlock } from "./current-block";
import { getMistakesKey } from "./mistakes-key";
import { type PathFacts, type StopClient } from "./path-facts";
import { type StopBlockData } from "./stop-block-plan";
import { toMistakesStop } from "./stop-view";

type Eligible = Mistake & { replay: MistakeReplay };

/** What picks a stage's mistakes, read before the learner's lock so the pick under it waits on nothing else. */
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

const readActiveMistakes = preparedRead({ goalId: param.uuid }, (values) =>
  prisma.orm.public.StudySessionBlock.where((row) =>
    and(
      row.mistakesStage.isNotNull(),
      row.session.some((session) => session.goalId.eq(values.goalId)),
      row.status.eq("active"),
    ),
  )
    .orderBy([(row) => row.createdAt.desc(), (row) => row.id.desc()])
    .select("id", "mistakesStage", "payload", "sessionId", "status")
    .prepared.first(),
);

/** The goal's started mistakes run, whichever stage it began in. */
function findActiveMistakes({ client, goalId }: { client: StopClient; goalId: string }) {
  return readActiveMistakes({ goalId }, client);
}

/**
 * The numbered stage whose start the goal is at: no item of it is done and no block was started for
 * one of them. A practice the learner's settings hide is skipped, so it touches nothing. Null beside
 * a long task and once the path is over.
 */
function findStartingStage({
  current,
  facts,
}: {
  current: CurrentBlock;
  facts: PathFacts;
}): number | null {
  if (current.kind !== "lessons" && current.kind !== "preparing") {
    return null;
  }

  const { stage } = current;
  const started = new Set(facts.active.flatMap(({ payload }) => payload.planItemId ?? []));

  const touched = stage.items.some(
    (item) => item.status === "done" || (item.id !== null && started.has(item.id)),
  );

  return stage.number === null || stage.id === null || touched ? null : stage.id;
}

/**
 * A stage's mistakes are offered once: not after they were started or skipped for it, and not before
 * the goal's first finished lesson, since nothing of its own was missed before it.
 */
async function isStageUnclaimed({
  client,
  facts,
  goal,
  stage,
}: {
  client: StopClient;
  facts: PathFacts;
  goal: Goal;
  stage: number;
}): Promise<boolean> {
  const itemIds = facts.items.flatMap((item) => (item.stage === stage && item.id ? [item.id] : []));

  const [claim, lesson, started] = await Promise.all([
    client.orm.public.StudySessionBlock.where({
      mistakesPlanId: facts.planId,
      mistakesStage: stage,
    })
      .select("id")
      .first(),
    client.orm.public.StudySessionBlock.where((row) =>
      and(
        row.kind.eq("learn"),
        row.session.some((session) => session.goalId.eq(goal.id)),
        row.status.eq("completed"),
      ),
    )
      .select("id")
      .first(),
    // A lesson started and then skipped leaves no active block, but the stage was begun all the same.
    itemIds.length > 0
      ? client.orm.public.StudySessionBlock.where((block, tools) =>
          and(
            or(...itemIds.map((id) => jsonAt(tools, block.payload, ["planItemId"]).eq(id))),
            block.session.some({ goalId: goal.id }),
            block.startedAt.isNotNull(),
          ),
        )
          .select("id")
          .first()
      : null,
  ]);

  return !claim && !started && lesson !== null;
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
}: {
  client: StopClient;
  facts: Pick<PathFacts, "timeZone" | "today">;
  goal: Goal;
  inputs: MistakesInputs;
}): Promise<Eligible[]> {
  const [mistakes, held] = await Promise.all([
    client.orm.public.Mistake.where(openVisibleMistakeWhere)
      .where(mistakesOf(goal))
      .where((row) =>
        and(
          not(
            row.attempt.some((attempt) =>
              attempt.studySession.some((studySession) => studySession.goalId.neq(goal.id)),
            ),
          ),
          row.missedAt.gte(goal.createdAt),
          row.missedAt.lt(getStartOfLocalDay({ localDate: facts.today, timeZone: facts.timeZone })),
          row.skillId.in(inputs.skillIds),
        ),
      )
      .orderBy([(row) => row.missedAt.asc(), (row) => row.id.asc()])
      .all(),
    client.orm.public.StudySessionBlock.where((row) =>
      and(
        row.mistakesStage.isNotNull(),
        row.session.some((session) => session.userId.eq(goal.userId)),
        row.status.eq("active"),
      ),
    )
      .select("payload")
      .all(),
  ]);

  const reserved = new Set(held.flatMap((block) => readBlockPayload(block).mistakeIds));
  const free = mistakes.filter((mistake) => !reserved.has(mistake.id));
  const replays = await loadMistakeReplays({ mistakes: free, tx: client, userId: goal.userId });

  const playable = free.flatMap((mistake) => {
    const replay = replays.get(mistake.id);
    return replay ? [{ ...mistake, replay }] : [];
  });

  const silent = playable.some((mistake) => isSpoken(mistake)) && !(await inputs.canSpeak());
  return silent ? playable.filter((mistake) => !isSpoken(mistake)) : playable;
}

type AskableInput = Parameters<typeof loadAskableMistakes>[0];

/** Whether the goal has a mistake to fix today. */
export async function hasEligibleMistake(input: AskableInput): Promise<boolean> {
  const askable = await loadAskableMistakes(input);
  return askable.length > 0;
}

/** The goal's mistakes to fix today, with a question asked twice counted once. */
export async function loadEligibleMistakes(input: AskableInput): Promise<Eligible[]> {
  const askable = await loadAskableMistakes(input);
  const seen = new Set<string>();

  return askable.filter((mistake) => {
    const key = getMistakeQuestionKey(mistake.replay);
    const isNew = !seen.has(key);
    seen.add(key);
    return isNew;
  });
}

/** Ten at most, one per topic first, with the questions on one passage asked one after another. */
export function pickStageMistakes(eligible: readonly Eligible[]): Eligible[] {
  const picked = selectMistakesToPractice({ limit: QUESTION_CAP, mistakes: eligible });

  const passages = Map.groupBy(picked, ({ id, replay }) =>
    replay.kind === "item" && replay.item.set ? replay.item.set.id : id,
  );

  return [...passages.values()].flat();
}

export function toMistakesBlock({
  facts,
  picked,
  stage,
}: {
  facts: Pick<PathFacts, "planId">;
  picked: readonly Eligible[];
  stage: number;
}): StopBlockData {
  const minutes = picked.reduce((sum, { replay }) => sum + getReplayMinutes(replay), 0);

  return {
    canDo: null,
    estimatedMinutes: toMinutes(minutes),
    kind: "practice",
    lessonId: null,
    mistakesPlanId: facts.planId,
    mistakesStage: stage,
    payload: toBlockPayload({ mistakeIds: picked.map((mistake) => mistake.id) }),
  };
}

/** How many of a run's mistakes it already asked, on whatever day. */
async function countServed({
  block,
  client,
  goal,
}: {
  block: { id: string; payload: ReturnType<typeof readBlockPayload> };
  client: StopClient;
  goal: Goal;
}): Promise<number> {
  const answers = await client.orm.public.Attempt.where((row, tools) =>
    and(
      jsonAt(tools, row.answer, ["practiceBlockId"]).eq(block.id),
      row.studySessionId.isNull(),
      row.userId.eq(goal.userId),
    ),
  )
    .select("answer")
    .all();

  const served = new Set([
    ...answers.flatMap(({ answer }) => readPracticeMistakeId(answer) ?? []),
    ...block.payload.uncheckedMistakeIds,
  ]);

  return block.payload.mistakeIds.filter((id) => served.has(id)).length;
}

/**
 * What a request naming a stage's mistakes reaches, read again under the learner's lock: the goal's
 * run under way when it began in that stage, else the offer at the start of the stage the goal is
 * at. Null for any other stage.
 */
export async function findStageMistakes({
  client,
  facts,
  goal,
  stage,
}: {
  client: StopClient;
  facts: PathFacts;
  goal: Goal;
  stage: number;
}): Promise<{ active: { id: string } | null } | null> {
  const active = await findActiveMistakes({ client, goalId: goal.id });

  if (active) {
    return active.mistakesStage === stage ? { active } : null;
  }

  const offered =
    findStartingStage({ current: findCurrentBlock(facts), facts }) === stage &&
    (await isStageUnclaimed({ client, facts, goal, stage }));

  return offered ? { active: null } : null;
}

/**
 * The goal's mistakes stop: its run under way, else the offer at the start of the stage it's at when
 * a mistake is there to fix. It writes nothing.
 */
export async function loadMistakesStop({
  client,
  current,
  facts,
  goal,
  readPlan,
}: {
  client: StopClient;
  current: CurrentBlock;
  facts: PathFacts;
  goal: Goal;
  readPlan?: () => Promise<GoalPlan>;
}): Promise<GoalStop | null> {
  const active = await findActiveMistakes({ client, goalId: goal.id });

  if (active && active.mistakesStage !== null) {
    const block = { ...active, payload: readBlockPayload(active) };
    const answered = await countServed({ block, client, goal });

    return toMistakesStop({ answered, block, key: getMistakesKey(active.mistakesStage) });
  }

  const stage = findStartingStage({ current, facts });

  if (stage === null || !(await isStageUnclaimed({ client, facts, goal, stage }))) {
    return null;
  }

  const inputs = await loadMistakesInputs({ goal, readPlan });

  return (await hasEligibleMistake({ client, facts, goal, inputs }))
    ? toMistakesStop({ answered: 0, block: null, key: getMistakesKey(stage) })
    : null;
}
