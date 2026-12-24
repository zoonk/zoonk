import "server-only";
import { type Goal, type IdList, param, preparedRead, prisma } from "@zoonk/db";
import { MINUTES_PER_REVIEW } from "../learner/review-load";
import {
  PRACTICE_MINUTES_PER_QUESTION,
  WRITTEN_OR_SPOKEN_MINUTES,
} from "../sessions/block-minutes";
import { mistakesOf, openVisibleMistakeWhere } from "./_utils/visible-mistake";
import { type MistakeReplay, loadMistakeReplays } from "./mistake-replay";

export type PracticeMistake = {
  createdAt: Date;
  id: string;
  missedAt: Date;
  skillId: string | null;
};

export type TimedPracticeMistake = PracticeMistake & { minutes: number };

type MaterialMistake = PracticeMistake & {
  attemptId?: string | null;
  itemId: string | null;
  stepId: string | null;
  snapshot: unknown;
  userId: string;
};

export function getReplayMinutes(replay: MistakeReplay): number {
  const format = replay.kind === "item" ? replay.item.format : replay.lesson.step.kind;

  if (format === "typed" || format === "spokenAnswer" || format === "typedAnswer") {
    return WRITTEN_OR_SPOKEN_MINUTES;
  }

  return format === "numeric" ? PRACTICE_MINUTES_PER_QUESTION : MINUTES_PER_REVIEW;
}

/** Eligibility and playback use the same exact original, never another question on its skill. */
export async function filterMistakesWithPracticeMaterial({
  mistakes,
}: {
  mistakes: readonly MaterialMistake[];
}): Promise<TimedPracticeMistake[]> {
  const userId = mistakes[0]?.userId;

  if (!userId) {
    return [];
  }

  const material = await loadMistakeReplays({ mistakes, userId });

  return mistakes.flatMap(({ createdAt, id, missedAt, skillId }) => {
    const replay = material.get(id);

    return replay ? [{ createdAt, id, minutes: getReplayMinutes(replay), missedAt, skillId }] : [];
  });
}

function openMistakes(goal: Parameters<typeof mistakesOf>[0], skillIds: IdList) {
  return prisma.orm.public.Mistake.where(openVisibleMistakeWhere)
    .where(mistakesOf(goal))
    .where((row) => row.skillId.in(skillIds))
    .orderBy([(row) => row.createdAt.asc(), (row) => row.id.asc()]);
}

const readOwnMistakes = preparedRead({ skillIds: param.uuids, userId: param.uuid }, (values) =>
  openMistakes({ userId: values.userId }, values.skillIds).prepared.all(),
);

const readCompanyMistakes = preparedRead(
  { organizationId: param.uuid, skillIds: param.uuids, userId: param.uuid },
  (values) => openMistakes(values, values.skillIds).prepared.all(),
);

export async function loadPracticeMistakes({
  goal,
  skillIds,
}: {
  goal: Pick<Goal, "organizationId" | "userId">;
  skillIds: readonly string[];
}): Promise<TimedPracticeMistake[]> {
  const { organizationId, userId } = goal;

  const mistakes = await (organizationId
    ? readCompanyMistakes({ organizationId, skillIds, userId })
    : readOwnMistakes({ skillIds, userId }));

  return filterMistakesWithPracticeMaterial({ mistakes });
}
