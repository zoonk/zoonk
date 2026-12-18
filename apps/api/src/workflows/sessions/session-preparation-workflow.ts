import { startListeningSets } from "@/lib/listening-sets";
import { type SessionPreparation } from "@zoonk/core/lookahead/session-preparation";
import { getWorkflowMetadata, sleep } from "workflow";
import { type ContentAnalytics } from "../_shared/content-analytics";
import { repeatUntil } from "../_shared/repeat-until";
import { claimRunToken } from "../_shared/run-token";
import { settle } from "../_shared/workflow-report";
import { startAll, whileLessonsAsked } from "../goals/goal-outlines";
import { startMockSupply } from "../goals/mock-questions-workflow";
import { prepareFocusTestItems, preparePlacementItems } from "../goals/placement-items";
import {
  listLessonFieldItemTargetsStep,
  prepareSkillFieldItems,
  readGoalField,
} from "../goals/steps/field-items-steps";
import { loadGoalCurriculumStep } from "../goals/steps/goal-curriculum-steps";
import { endLessonsAskStep } from "../goals/steps/goal-lookahead-steps";
import { preparePresentations } from "../lessons/lesson-presentation-workflow";
import { startChallengeQuestions } from "./challenge-question-starts";
import { prepareExampleLines } from "./prepare-example-lines";
import { prepareFieldChallenge } from "./prepare-field-challenge";
import {
  type PlanLessonPreparationInput,
  outlineAndReselect,
  selectPlanLessons,
} from "./prepare-plan-lessons";
import { prepareToolVersion } from "./prepare-tool-version";
import { writeLanguageCalls } from "./steps/language-call-steps";
import { listLearnerVersionTargetsStep } from "./steps/personal-versions-steps";
import {
  type ClaimQuestions,
  type SessionPreparationRequest,
  decidePreparationStep,
} from "./steps/preparation-decision-step";
import { countLessonsBeingWrittenStep } from "./steps/session-preparation-steps";

type SessionPreparationInput = PlanLessonPreparationInput & {
  claimQuestions: ClaimQuestions | null;
};

export type SessionPreparationResult =
  | { laterLessonIds: string[]; lessonIds: string[]; status: "prepared" }
  | { status: "alreadyRunning" | "guest" | "skipped" };

const WRITING_POLL = "15s";
const MAX_WRITING_POLLS = 40;

async function preparePersonalLayer({
  analytics,
  goalId,
  lessonIds,
  userId,
}: {
  analytics: ContentAnalytics;
  goalId: string;
  lessonIds: string[];
  userId: string;
}) {
  const { workflowRunId } = getWorkflowMetadata();
  const context = { analytics, workflowRunId };
  const field = await readGoalField({ ...context, goalId });

  const [fieldItems, versions] = await Promise.all([
    field ? listLessonFieldItemTargetsStep({ field, lessonIds }) : [],
    listLearnerVersionTargetsStep({ goalId, lessonIds }),
  ]);

  await settle("personalLayer", [
    ...fieldItems.map((target) => prepareSkillFieldItems({ ...context, target })),
    ...versions.tools.map((target) => prepareToolVersion({ ...context, target })),
    ...versions.challenges.map((target) => prepareFieldChallenge({ ...context, target })),
    preparePresentations({ goalId, lessonIds }),
    prepareExampleLines({ lessonIds, userId }),
  ]);
}

function waitForWrittenLessons(lessonIds: string[]): Promise<number> {
  if (lessonIds.length === 0) {
    return Promise.resolve(0);
  }

  return repeatUntil({
    done: (writing) => writing === 0,
    run: () => countLessonsBeingWrittenStep(lessonIds),
    times: MAX_WRITING_POLLS,
    wait: () => sleep(WRITING_POLL),
  });
}

async function personalizeLessons({
  analytics,
  input,
  preparation,
}: {
  analytics: ContentAnalytics;
  input: PlanLessonPreparationInput;
  preparation: SessionPreparation;
}) {
  using claim = await claimRunToken(`session-personal:${input.userId}`);

  if (claim.conflict) {
    return;
  }

  await waitForWrittenLessons(preparation.lessonIds);

  await preparePersonalLayer({
    analytics,
    goalId: input.goalId,
    lessonIds: preparation.plannedLessonIds,
    userId: input.userId,
  });
}

/**
 * The goal's placement questions and the questions that confirm its claims are the skills' own tap
 * questions, so one run at a time writes them: a second preparation of the same goal writes none.
 */
async function writePlacementQuestions({
  analytics,
  input,
}: {
  analytics: ContentAnalytics;
  input: SessionPreparationInput;
}) {
  using claim = await claimRunToken(`placement-items:${input.goalId}`);

  if (claim.conflict) {
    return;
  }

  const { workflowRunId } = getWorkflowMetadata();

  await prepareFocusTestItems({ analytics, goalId: input.goalId, workflowRunId });

  const { claimQuestions } = input;

  if (claimQuestions && claimQuestions.skillIds.length > 0) {
    await preparePlacementItems({
      analytics,
      exceptAnswered: true,
      formats: ["tap"],
      goalId: input.goalId,
      later: true,
      skillIds: claimQuestions.skillIds,
      workflowRunId,
    });
  }
}

async function prepareLessons({
  analytics,
  input,
}: {
  analytics: ContentAnalytics;
  input: SessionPreparationInput;
}): Promise<SessionPreparationResult> {
  const selected = selectPlanLessons({ analytics, input });

  const lessonWork = whileLessonsAsked({
    goalId: input.goalId,
    lessonsAskedAt: input.lessonsAskedAt,
    run: async (started) => {
      const preparation = await selected;
      return preparation ? outlineAndReselect({ analytics, input, preparation, started }) : null;
    },
  });

  if (input.guest) {
    return { status: (await lessonWork) ? "guest" : "alreadyRunning" };
  }

  await startAll([
    lessonWork.then((preparation) =>
      preparation?.personalized ? personalizeLessons({ analytics, input, preparation }) : null,
    ),
    // The session's own prompts, questions and calls don't wait for the next topic's outline.
    selected.then((preparation) =>
      preparation
        ? startAll([
            writeLanguageCalls({ goalId: input.goalId, userId: input.userId }),
            writePlacementQuestions({ analytics, input }),
          ])
        : null,
    ),
  ]);

  const preparation = await lessonWork;

  if (!preparation) {
    return { status: "alreadyRunning" };
  }

  if (preparation.mockAhead) {
    const curriculum = await loadGoalCurriculumStep(input.goalId);

    await startMockSupply({
      examBlueprintId: curriculum?.goal.examBlueprintId ?? null,
      goalId: input.goalId,
      later: true,
    });
  }

  return {
    laterLessonIds: preparation.laterLessonIds,
    lessonIds: preparation.lessonIds,
    status: "prepared",
  };
}

export async function sessionPreparationWorkflow(
  request: SessionPreparationRequest,
): Promise<SessionPreparationResult> {
  "use workflow";

  const { platform, userId } = request;
  const { lessonsAskedAt } = request;
  const decision = await decidePreparationStep(request);

  if (decision.status === "skipped") {
    if (lessonsAskedAt) {
      await endLessonsAskStep({
        askedAt: lessonsAskedAt,
        goalId: request.goalId,
        startedCourseIds: [],
      });
    }

    return { status: "skipped" };
  }

  const { goalId } = decision;
  const analytics = { distinctId: userId, goalId, platform };

  if (decision.status === "ready") {
    await settle("sessionStarts", [
      decision.listening ? startListeningSets({ analytics, goalId, userId, wait: "later" }) : null,
      ...startChallengeQuestions(decision),
    ]);
  }

  return prepareLessons({
    analytics,
    input: {
      claimQuestions: decision.status === "ready" ? decision.claimQuestions : null,
      goalId,
      guest: decision.status === "guest",
      lessonsAskedAt,
      userId,
    },
  });
}
