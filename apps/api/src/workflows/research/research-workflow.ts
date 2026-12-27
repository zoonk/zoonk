import { type ExamResearchPlan } from "@zoonk/ai/tasks/research/research-plan";
import { formatExamName } from "@zoonk/core/exams/exam-name";
import { type ExamIdentity } from "@zoonk/core/library/exams/exam-identity";
import { type ResearchGoal } from "@zoonk/core/library/sources/plan-research";
import {
  type ResearchAnalytics,
  toPlanAnalytics,
} from "@zoonk/core/library/sources/research-analytics";
import { createHook, getWorkflowMetadata } from "workflow";
import { type Run } from "workflow/api";
import { asGoalLearner } from "../_shared/as-goal-learner";
import { claimRunToken, joinRun, startOnce } from "../_shared/run-token";
import { waitForAnswer } from "../_shared/wait-for-answer";
import { scheduleFreshnessChecksStep } from "../freshness/steps/schedule-freshness-checks-step";
import { getGoalContentToken, goalContentWorkflow } from "../goals/goal-content-workflow";
import { toResearchAnalytics } from "./_utils/research-analytics";
import { lookUpExamDays } from "./exam-days";
import {
  type SavedBlueprint,
  readExamBlueprint,
  reconcileReadExamBlueprint,
} from "./read-exam-blueprint";
import { researchProduct } from "./research-product";
import { type ResearchResult, researchResultSchema } from "./research-result";
import { type ResearchContext, findAndStoreSources, researchSources } from "./research-sources";
import { detectResearchTopic } from "./research-topic";
import { lookUpChoiceOptionsStep } from "./steps/choice-options-step";
import { lookUpCourseWeightsStep } from "./steps/course-weights-step";
import { ensureExamWords } from "./steps/exam-words-steps";
import { findExamBlueprintStep } from "./steps/find-exam-blueprint-step";
import {
  linkGoalToBlueprintStep,
  refreshFollowerSummariesStep,
  unlinkGoalFromSharedExamStep,
} from "./steps/link-goal-step";
import { loadResearchGoalStep } from "./steps/load-research-goal-step";
import { recordNoticeFormatsStep } from "./steps/notice-formats-step";
import {
  planExamResearchStep,
  planSharedExamSearchStep,
  planSourceResearchStep,
} from "./steps/plan-research-step";
import { recordResearchOutcomeStep } from "./steps/record-research-outcome-step";
import { recordResearchRunStep } from "./steps/record-research-run-step";
import { lookUpSubjectQuestionsStep } from "./steps/subject-questions-step";
import { lookUpTargetCutoffStep } from "./steps/target-cutoff-step";
import { lookUpTopicFrequencyStep } from "./steps/topic-frequency-step";
import { waitForMaterialReading } from "./wait-for-material-reading";

export function getGoalResearchToken(goalId: string): string {
  return `research-goal:${goalId}`;
}

export function getExamCountryToken(goalId: string): string {
  return `research-country:${goalId}`;
}

/**
 * Another country's exam by the same name is another exam, so none is read before the learner says
 * whose. Their answer owes this research (`researchGoal`), which wakes this wait, or starts a new run
 * once the wait has ended. The goal is read again once the wait exists, and again only after the
 * wait is closed, so an answer that woke it is always read and one saved too late starts a new run.
 */
async function waitForExamCountry(goal: ResearchGoal): Promise<ResearchGoal | null> {
  if (!goal.awaitingCountry) {
    return goal;
  }

  {
    using answered = createHook({ token: getExamCountryToken(goal.id) });

    if (await answered.getConflict()) {
      return null;
    }

    const current = await loadResearchGoalStep(goal.id);

    if (current && !current.awaitingCountry) {
      return current;
    }

    await waitForAnswer(answered);
  }

  const latest = await loadResearchGoalStep(goal.id);

  return latest?.awaitingCountry ? null : latest;
}

export type ResearchInput = {
  goalId: string;
  /** When absent or empty, research reads the material the learner uploaded with the goal. */
  sourceIds?: string[];
};

async function finishExam({
  analytics,
  examBlueprintId,
  goal,
  isShared,
  saved,
}: {
  analytics: ResearchAnalytics;
  examBlueprintId: string;
  goal: ResearchGoal;
  isShared: boolean;
  saved?: SavedBlueprint | null;
}): Promise<ResearchResult> {
  const words = { analytics, examBlueprintId, language: goal.language };

  // Linking saves the options the learner named, so the exam has their language's names first.
  await ensureExamWords({ ...words, wait: "learner" });

  // Refused when the notice is another country's than the one the learner gave for their exam.
  if (!(await linkGoalToBlueprintStep({ examBlueprintId, goalId: goal.id }))) {
    return { reason: "noOfficialSource", status: "needsUpload" };
  }

  if (isShared) {
    await Promise.all([
      // oxlint-disable-next-line zoonk/no-silent-catch -- The lookups only add to the notice and the plan, and the next research or freshness check runs a failed one again.
      Promise.allSettled([
        lookUpChoiceOptionsStep({ analytics, examBlueprintId }),
        lookUpExamDays({ analytics, examBlueprintId, exceptGoalId: goal.id, weekly: false }),
        lookUpSubjectQuestionsStep({ analytics, examBlueprintId }),
        lookUpTopicFrequencyStep({ analytics, examBlueprintId }),
        lookUpCourseWeightsStep({ analytics, goalId: goal.id }),
        lookUpTargetCutoffStep({ analytics, goalId: goal.id }),
      ]),
      scheduleFreshnessChecksStep([{ examBlueprintId, kind: "exam" }]),
    ]);

    // The reconcile saves only onto the notice it read, so it reads the one the lookups wrote.
    if (saved) {
      // oxlint-disable-next-line zoonk/no-silent-catch -- The daily sweep's notice repairs catch a reconcile that fails here.
      await Promise.allSettled([
        reconcileReadExamBlueprint({ analytics, exceptGoalId: null, saved, shared: true }),
      ]);
    }

    await refreshFollowerSummariesStep(examBlueprintId);
  }

  return { examBlueprintId, sourceIds: [], status: "ready" };
}

type ExamLookup = Awaited<ReturnType<typeof findExamBlueprintStep>>;

/**
 * Waits for the run already researching this exam. Its answer is about its own goal, which may have
 * changed or gone after the exam was stored, so the exam is looked up again before `result` takes
 * that answer. A null `result` leaves the learner's own research to go on from `lookup`.
 */
async function joinRunningResearch({
  context: { analytics, goal, uploads },
  findExam,
  lookup: before,
  run,
}: {
  context: ResearchContext<ExamResearchPlan>;
  findExam: () => Promise<ExamLookup>;
  lookup: ExamLookup;
  run: Run<unknown>;
}): Promise<{ lookup: ExamLookup; result: ResearchResult | null }> {
  const joined = researchResultSchema.safeParse(await joinRun(run)).data;
  const refused = joined?.status === "needsUpload" ? joined : null;
  const answered = joined?.status === "ready" ? joined.examBlueprintId : null;
  const lookup = answered || uploads.length > 0 ? before : await findExam();
  const stored = lookup.isCurrent || refused ? lookup.blueprintId : null;
  const examBlueprintId = answered ?? (uploads.length > 0 ? null : stored);

  if (!examBlueprintId) {
    return { lookup, result: refused };
  }

  const isShared = !lookup.identity.ownerId;
  return { lookup, result: await finishExam({ analytics, examBlueprintId, goal, isShared }) };
}

/** An edition's year and number ("47º Exame", "1º semestre de 2026"), never the words around them. */
const EDITION_NUMBERS = /\b\d{1,4}(?:[./]\d{1,4})?\b/gu;

async function findExamSources({
  context: { analytics, goal, plan, uploads },
  identity,
}: {
  context: ResearchContext<ExamResearchPlan>;
  identity: ExamIdentity;
}): Promise<{ board: string | null; notDownloaded: string[]; sourceIds: string[] }> {
  if (uploads.length > 0) {
    return { board: null, notDownloaded: [], sourceIds: uploads };
  }

  const search = await planSharedExamSearchStep({
    analytics: toPlanAnalytics({ analytics, personal: goal.planPersonal }),
    edition: plan.edition?.match(EDITION_NUMBERS)?.join(" ") ?? null,
    identity,
    wait: "learner",
  });

  return findAndStoreSources({
    analytics,
    personalPlan: goal.planPersonal,
    plan: search,
    requireOfficial: true,
    topic: "exam",
  });
}

async function researchExam(context: ResearchContext<ExamResearchPlan>): Promise<ResearchResult> {
  const { analytics, goal, plan, uploads } = context;

  // A teacher's test is only the class's material, never the public notice onboarding matched by
  // its name ("Biology test").
  if (plan.classTest) {
    await unlinkGoalFromSharedExamStep(goal.id);
  }

  if (plan.classTest && uploads.length === 0) {
    return { reason: "classMaterial", status: "needsUpload" };
  }

  // Whatever a learner uploads, even a file published somewhere, describes the exam only to them.
  const isPrivate = plan.classTest || uploads.length > 0;

  const findExam = () =>
    findExamBlueprintStep({
      contentCountry: goal.contentCountry,
      identity: {
        board: plan.board,
        country: plan.country,
        language: plan.language,
        name: plan.name,
        ownerId: isPrivate ? goal.userId : null,
        role: plan.role,
      },
      linkedBlueprintId: goal.examBlueprintId,
      searchTerms: plan.searchTerms,
    });

  const lookup = await findExam();
  const { blueprintId, identity, identityKey, isCurrent } = lookup;

  if (blueprintId && isCurrent && uploads.length === 0) {
    const isShared = !identity.ownerId;
    return finishExam({ analytics, examBlueprintId: blueprintId, goal, isShared });
  }

  using claim = await claimRunToken(`research:${identity.language}:${identityKey}`);

  if (!claim.conflict) {
    return await readExam({ context, lookup });
  }

  const joined = await joinRunningResearch({ context, findExam, lookup, run: claim.conflict });
  return joined.result ?? (await readExam({ context, lookup: joined.lookup }));
}

async function readExam({
  context,
  lookup: { blueprintId, identity },
}: {
  context: ResearchContext<ExamResearchPlan>;
  lookup: ExamLookup;
}): Promise<ResearchResult> {
  const { analytics, goal, uploads } = context;
  const { board, notDownloaded, sourceIds } = await findExamSources({ context, identity });

  // A reading of the learner's uploads is theirs, even when the exam is shared, so its calls never
  // reach providers that train on prompts.
  const reading = {
    analytics: uploads.length > 0 ? { ...analytics, contentScope: "personal" as const } : analytics,
    background: false,
    board,
    exceptGoalId: goal.id,
    identity,
    isNew: !blueprintId,
    notDownloaded,
    sourceIds,
  };

  const [saved] =
    sourceIds.length > 0
      ? await Promise.all([
          readExamBlueprint(reading),
          !blueprintId && uploads.length === 0
            ? recordNoticeFormatsStep({
                analytics,
                exam: formatExamName(identity),
                goalId: goal.id,
                sourceIds,
              })
            : null,
        ])
      : [null];

  // An exam's content rarely changes between editions, so the last one still guides study.
  const examBlueprintId = saved?.examBlueprintId ?? blueprintId;

  if (!examBlueprintId) {
    return {
      reason: sourceIds.length > 0 ? "unverified" : "noOfficialSource",
      status: "needsUpload",
    };
  }

  return finishExam({ analytics, examBlueprintId, goal, isShared: !identity.ownerId, saved });
}

async function research({
  goal,
  input,
  runId,
}: {
  goal: ResearchGoal;
  input: ResearchInput;
  runId: string;
}): Promise<ResearchResult> {
  const topic = await detectResearchTopic(goal);

  if (topic === "none") {
    return { status: "notNeeded" };
  }

  const analytics = toResearchAnalytics({ goal, runId });
  const uploads = input.sourceIds?.length ? input.sourceIds : goal.uploadIds;

  if (topic === "exam") {
    const plan = await planExamResearchStep({ analytics, goal });
    return researchExam({ analytics, goal, plan, uploads });
  }

  if (topic === "product") {
    return researchProduct({ analytics, goal, uploads });
  }

  const plan = await planSourceResearchStep({ analytics, goal, topic });
  return researchSources({ analytics, goal, plan, topic, uploads });
}

export async function researchWorkflow(input: ResearchInput): Promise<ResearchResult> {
  "use workflow";

  const { workflowRunId } = getWorkflowMetadata();

  await recordResearchRunStep({ goalId: input.goalId, runId: workflowRunId });
  const loaded = await loadResearchGoalStep(input.goalId);
  const goal = loaded && (await waitForExamCountry(loaded));

  if (!goal) {
    return { status: "missing" };
  }

  const sourceIds = input.sourceIds?.length ? input.sourceIds : goal.uploadIds;

  if (sourceIds.length > 0) {
    await waitForMaterialReading({ kind: "sources", sourceIds });
  }

  const result = await asGoalLearner<ResearchResult>({
    again: async () => {
      const latest = await loadResearchGoalStep(goal.id);

      return latest
        ? research({ goal: latest, input, runId: workflowRunId })
        : { status: "missing" };
    },
    goalId: goal.id,
    run: () => research({ goal, input, runId: workflowRunId }),
    userId: goal.userId,
  });

  await recordResearchOutcomeStep({ goalId: goal.id, result, runId: workflowRunId });

  // A goal with nothing to research still follows the material its learner just added.
  const readsUpload = result.status === "ready" || result.status === "notNeeded";

  if (input.sourceIds?.length && readsUpload) {
    const rebuild = { goalId: goal.id, rebuild: true };
    await startOnce(goalContentWorkflow, [rebuild], getGoalContentToken(rebuild));
  }

  return result;
}
