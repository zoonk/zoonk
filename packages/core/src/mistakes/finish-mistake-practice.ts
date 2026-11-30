import "server-only";
import { type Goal, prisma } from "@zoonk/db";
import { trackLearnerEvents } from "../analytics/track-learner-event";
import { revalidateCacheTags } from "../cache/revalidate-cache-tags";
import { getUserProgressCacheTag } from "../cache/tags";
import { findOwnedGoal } from "../learner/_utils/owned-goal";
import { unchanged, writeLearnerChange } from "../learner/_utils/write-learner-change";
import { celebrateProgress } from "../milestones/celebrate-progress";
import { type MissionMomentView } from "../sessions/completion-contract";
import { finishStudyBlock } from "../sessions/finish-study-block";
import { withActivityMissionMoment } from "../sessions/missions/activity-mission-result";
import { settleLearnerMissions } from "../sessions/missions/settle-learner-missions";
import { type ProgressCelebration } from "../sessions/progress-celebration";
import { getSession } from "../users/get-session";
import { findPracticeMock, mockMistakeWhere } from "./_utils/mock-practice";
import { findPracticeBlock, markUncheckedBlockMistakes } from "./_utils/practice-block";
import { readPracticeMistakeId } from "./_utils/practice-claim";
import { hasPracticeRemaining } from "./_utils/practice-entries";
import { loadPracticeAnswers } from "./_utils/practice-runs";
import { settleLockedPracticeRun } from "./_utils/settle-practice-run";
import { type MistakePracticeFinishInput } from "./contract";
import { getPracticeTimeZone } from "./mistake-availability";

type MistakePracticeSummary = ProgressCelebration & {
  brainPower: number;
  correct: number;
  hasMorePractice: boolean;
  /** The missions the run completed, for the end of its screen; null when it completed none. */
  missionMoment: MissionMomentView | null;
  seconds: number;
  total: number;
};

export type FinishMistakePracticeResult =
  | { result: MistakePracticeSummary; status: "ready" }
  | { status: "invalid" }
  | { status: "notFound" }
  | { status: "unauthorized" };

async function resolveGoal(goalId: string | undefined): Promise<Goal | "notFound" | null> {
  if (!goalId) {
    return null;
  }

  const owned = await findOwnedGoal(goalId);
  return owned.status === "ready" ? owned.goal : "notFound";
}

function settlePracticeRun(input: Parameters<typeof settleLockedPracticeRun>[1]) {
  return writeLearnerChange({ userId: input.userId }, async (tx) => {
    const result = await settleLockedPracticeRun(tx, input);
    return result.counted ? result : unchanged(result);
  });
}

async function loadCompletionScope(input: MistakePracticeFinishInput, userId: string) {
  const { blockId, mockId } = input;

  const [block, mock, answers] = await Promise.all([
    blockId ? findPracticeBlock({ blockId, userId }) : null,
    mockId ? findPracticeMock({ mockId, userId }) : null,
    loadPracticeAnswers({ answerIds: input.answerIds, userId }),
  ]);

  if (
    (blockId && (!block || (input.goalId && block.session.goalId !== input.goalId))) ||
    (mockId && (!mock || blockId))
  ) {
    return { status: "notFound" as const };
  }

  const scope = block ? block.session : mock;
  const goal = scope ? scope.goal : await resolveGoal(input.goalId);

  if (goal === "notFound") {
    return { status: "notFound" as const };
  }

  if (!answers || (!block && answers.length === 0)) {
    return { status: "invalid" as const };
  }

  const answerMistakes = new Set(answers.map(({ answer }) => readPracticeMistakeId(answer) ?? ""));

  if (block && [...answerMistakes].some((id) => !block.mistakeIds.includes(id))) {
    return { status: "invalid" as const };
  }

  if (mockId) {
    const matches = await prisma.mistake.count({
      where: { ...(await mockMistakeWhere({ mockId, userId })), id: { in: [...answerMistakes] } },
    });

    if (matches !== answerMistakes.size) {
      return { status: "invalid" as const };
    }
  }

  return { answers, block, goal, status: "ready" as const };
}

/** Send every answer so far after each answer and once more with ended=true on stop; retries count only fresh answers. */
export async function finishMistakePractice(
  input: MistakePracticeFinishInput,
): Promise<FinishMistakePracticeResult> {
  const session = await getSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  const userId = session.user.id;
  const scope = await loadCompletionScope(input, userId);

  if (scope.status !== "ready") {
    return scope;
  }

  const { answers, block, goal } = scope;
  const timeZone = await getPracticeTimeZone({ goal, timeZone: input.timeZone, userId });

  const { counted, progress, result, runId } = await settlePracticeRun({
    answers,
    goalId: goal?.id ?? null,
    timeZone,
    userId,
  });

  if (block) {
    await markUncheckedBlockMistakes({
      blockId: block.block.id,
      mistakeIds: input.unplayableMistakeIds ?? [],
      userId,
    });

    await finishStudyBlock({
      blockId: block.block.id,
      input: { timeZone },
      sessionId: block.session.id,
    });
  }

  const source = runId ? { id: runId, kind: "mistakePractice" } : null;

  const celebration = await celebrateProgress({
    progress,
    settleDay: source ? () => settleLearnerMissions({ source, timeZone, userId }) : undefined,
    userId,
  });

  // Answers count as they come, so a run's last finish usually has nothing new. It expires tags
  // anyway: only that drops the notebook the browser kept, which still shows what the run fixed.
  if (counted || input.ended) {
    revalidateCacheTags([getUserProgressCacheTag(userId)]);
  }

  if (input.ended && result.total > 0) {
    await trackLearnerEvents({
      events: [
        {
          name: "Mistake Practice Finished",
          properties: { correct: result.correct, questions: result.total },
        },
      ],
      goalId: goal?.id ?? null,
      userId,
    });
  }

  const hasMorePractice = await hasPracticeRemaining({ goal, input, timeZone, userId });

  return {
    result: await withActivityMissionMoment({
      result: { ...result, ...celebration, hasMorePractice },
      source,
      timeZone,
      userId,
    }),
    status: "ready",
  };
}
