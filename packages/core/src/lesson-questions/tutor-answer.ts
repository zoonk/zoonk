import "server-only";
import {
  type LessonQuestionAnswerCompletion,
  streamLessonQuestionAnswer,
} from "@zoonk/ai/tasks/lessons/lesson-question";
import { type PlanScopeContext } from "@zoonk/ai/tasks/lessons/lesson-question-context";
import { joinStepTexts, streamGoalTutorAnswer } from "@zoonk/ai/tasks/tutor/goal-tutor";
import {
  type GoalTutorAppToolRequest,
  type GoalTutorAppToolResult,
  type GoalTutorPlanChangeResult,
} from "@zoonk/ai/tasks/tutor/goal-tutor-cards";
import {
  type GoalTutorLookUpRequest,
  type GoalTutorLookUpResult,
} from "@zoonk/ai/tasks/tutor/goal-tutor-lookup";
import { listGoalTutorPages } from "@zoonk/ai/tasks/tutor/goal-tutor-pages";
import { type PlanChangeRequest } from "@zoonk/ai/tasks/tutor/plan-change-requests";
import { replaceEmDashes } from "@zoonk/utils/em-dashes";
import { safeAsync } from "@zoonk/utils/error";
import { logWarning } from "@zoonk/utils/logger";
import { keepAllowedMarkdownLinks } from "@zoonk/utils/markdown-links";
import { inReadingScript } from "@zoonk/utils/reading-script";
import { type MemoryChange } from "../memory/memory-contract";
import { type PlanChangeView } from "../plans/plan-view-contract";
import { getLessonScreen } from "./_utils/lesson-screen";
import { toAppToolResult } from "./_utils/tutor-app-tool-result";
import { isGoalTutorAnswer } from "./_utils/tutor-model";
import { toPlanChangeModelResult } from "./_utils/tutor-plan-change-result";
import { type TutorReader } from "./_utils/tutor-reader";
import {
  type claimLessonQuestionAnswer,
  completeLessonQuestionAnswer,
  failLessonQuestionAnswer,
  rememberLessonQuestionAnswer,
} from "./answer-lifecycle";
import { proposeTeachingChange } from "./figures/propose-teaching-change";
import { lookUpTutorData } from "./look-up-tutor-data";
import { offerTutorTool } from "./offer-tutor-tool";
import { proposeTutorPlanChange } from "./propose-tutor-plan-change";
import { type TeachingChangeAnswerView } from "./teaching-change-contract";
import { createAnswerLinks } from "./tutor-app-links";
import { type NewToolOffer } from "./tutor-tool-offer-contract";

const EMPTY_ANSWER_MESSAGE = "AI provider returned an empty lesson question answer";

type ClaimedAnswer = Extract<
  Awaited<ReturnType<typeof claimLessonQuestionAnswer>>,
  { status: "ready" }
>["claim"];

type AnswerGeneration =
  | ReturnType<typeof streamGoalTutorAnswer>
  | ReturnType<typeof streamLessonQuestionAnswer>;

type TutorAnswerTarget = {
  teachingRequested?: boolean;
  questionId: string;
  revision: number;
  shareAnswer: boolean;
};

export type TutorAnswerRun = {
  answer: AnswerGeneration;
  confirmationLanguage: string | null;
  /** No answer saves an app link nobody checked. */
  keepLinks: (markdown: string) => string;
  teaching?: TeachingChangeAnswerView[];
  offers: NewToolOffer[];
  proposals: { change: PlanChangeView; replaced: string[] }[];
  /** Streamed text is written in this reader's script (`createReadingScriptReplacer`). */
  reader: TutorReader | null;
  target: TutorAnswerTarget;
};

function toTarget(claim: ClaimedAnswer): TutorAnswerTarget {
  return { questionId: claim.questionId, revision: claim.revision, shareAnswer: claim.shareAnswer };
}

function startGoalTutorAnswer(
  claim: ClaimedAnswer & { contextSnapshot: PlanScopeContext },
): TutorAnswerRun {
  const { contextSnapshot } = claim;
  const target = toTarget(claim);
  const proposals: TutorAnswerRun["proposals"] = [];
  const offers: NewToolOffer[] = [];
  const teaching: TeachingChangeAnswerView[] = [];

  const proposePlanChange = async (
    requests: PlanChangeRequest[],
  ): Promise<GoalTutorPlanChangeResult> => {
    const { data, error } = await safeAsync(() =>
      proposeTutorPlanChange({ questionId: claim.questionId, requests, revision: claim.revision }),
    );

    if (error) {
      logWarning("[Goal Tutor Plan Change Error]", { error, questionId: claim.questionId });
      return { reason: "error", status: "notPossible" };
    }

    if (data.status === "proposed") {
      proposals.push({ change: data.change, replaced: data.replaced });
    }

    return toPlanChangeModelResult(data);
  };

  const offerAppTool = async ({
    area,
    country,
    goal,
    tool,
    topic,
  }: GoalTutorAppToolRequest): Promise<GoalTutorAppToolResult> => {
    const { data, error } = await safeAsync(() =>
      offerTutorTool({
        area,
        country,
        goalWords: goal,
        questionId: claim.questionId,
        revision: claim.revision,
        tool,
        topic,
      }),
    );

    if (error) {
      logWarning("[Goal Tutor App Tool Error]", { error, questionId: claim.questionId });
      return { reason: "unavailable", status: "unavailable", tool };
    }

    if (data.status === "offered") {
      offers.push(data.offer);
    }

    return toAppToolResult({ result: data, tool });
  };

  const lookUp = async (request: GoalTutorLookUpRequest): Promise<GoalTutorLookUpResult> => {
    const { data, error } = await safeAsync(() =>
      lookUpTutorData({ ...request, questionId: claim.questionId, revision: claim.revision }),
    );

    if (error) {
      logWarning("[Goal Tutor Lookup Error]", {
        error,
        questionId: claim.questionId,
        what: request.what,
      });
    }

    return !data || data.status === "unauthorized"
      ? { reason: "error", status: "unavailable", what: request.what }
      : data;
  };

  const { checkLinks, links } = createAnswerLinks(
    listGoalTutorPages({ selectedGoal: contextSnapshot.selectedGoal === true }),
  );

  return {
    answer: streamGoalTutorAnswer({
      addressForm: claim.addressForm,
      analytics: { ...claim.analytics, contentScope: "personal" },
      contextSnapshot,
      learnerMemory: claim.learnerMemory,
      learnerNames: claim.learnerNames,
      learnerNeeds: claim.learnerNeeds,
      links,
      lookUp,
      offerAppTool,
      practitioner: claim.practitioner,
      priorTurns: claim.priorTurns,
      proposePlanChange,
      proposeTeachingChange:
        contextSnapshot.screen &&
        (contextSnapshot.screen.scope.kind === "step" ||
          contextSnapshot.screen.scope.kind === "answer")
          ? async (input) => {
              target.teachingRequested = true;

              const { data, error } = await safeAsync(() =>
                proposeTeachingChange({
                  questionId: claim.questionId,
                  revision: claim.revision,
                  teaching: input,
                }),
              );

              if (error) {
                logWarning("[Goal Tutor Drawing Error]", { error, questionId: claim.questionId });
              }

              if (data && "card" in data) {
                teaching.push(data.card);

                if (data.status === "applied") {
                  return { status: data.status };
                }

                return {
                  status: data.status,
                  upcomingOnly: !data.card.figure || data.card.figure.status === "failed",
                };
              }

              return { status: data?.status ?? "notPossible" };
            }
          : undefined,
      question: claim.question,
      suggestion: claim.suggestion,
    }),
    confirmationLanguage: contextSnapshot.language,
    keepLinks: (markdown) => checkLinks(markdown).markdown,
    offers,
    proposals,
    reader: claim.reader,
    target,
    teaching,
  };
}

const WEB_ADDRESS = /^https?:\/\//iu;

function keepWebLinks(markdown: string): string {
  return keepAllowedMarkdownLinks({ isAllowed: (href) => WEB_ADDRESS.test(href), markdown })
    .markdown;
}

export function startTutorAnswer(claim: ClaimedAnswer): TutorAnswerRun {
  if (isGoalTutorAnswer(claim)) {
    return startGoalTutorAnswer(claim);
  }

  return {
    answer: streamLessonQuestionAnswer({
      addressForm: claim.addressForm,
      analytics: { ...claim.analytics, contentScope: claim.shareAnswer ? "shared" : "personal" },
      contextSnapshot: getLessonScreen(claim.contextSnapshot),
      learnerMemory: claim.learnerMemory,
      learnerNeeds: claim.learnerNeeds,
      practitioner: claim.practitioner,
      priorTurns: claim.priorTurns,
      question: claim.question,
      suggestion: claim.suggestion,
    }),
    confirmationLanguage: null,
    keepLinks: keepWebLinks,
    offers: [],
    proposals: [],
    reader: claim.reader,
    target: toTarget(claim),
  };
}

async function readCompletion({
  confirmation,
  run,
}: {
  confirmation: string | null;
  run: TutorAnswerRun;
}): Promise<{ completion: LessonQuestionAnswerCompletion; confirmation: string | null }> {
  const { generation, provenance } = run.answer;
  const [finalStep, steps] = await Promise.all([generation.finalStep, generation.steps]);

  // An answer's last step always writes (its tools are off), so one that ends on a tool call was
  // cut off: a provider error after a tool step leaves no error on the step before it.
  const failed = finalStep.finishReason === "error" || finalStep.finishReason === "tool-calls";
  const words = joinStepTexts(steps);
  const confirmed = failed || words ? null : confirmation;
  const text = words || confirmed;

  if (failed || !text) {
    throw new Error(EMPTY_ANSWER_MESSAGE);
  }

  const { generatedAt, model, promptVersion, provider, runId } = await provenance;

  return {
    completion: {
      answer: run.keepLinks(text),
      finishReason: finalStep.finishReason,
      generatedAt,
      model,
      promptVersion,
      provider,
      runId,
    },
    confirmation: confirmed,
  };
}

/** The learner asked again or deleted the question while this answer ran, so it has no place to save. */
class SupersededAnswerError extends Error {
  override name = "SupersededAnswerError";
}

/**
 * True when the learner ended the answer themselves, by leaving (an abort) or asking again, so its
 * failure is no one's to fix. The SDK's own deadlines abort with a `TimeoutError` instead.
 */
export function isEndedByLearner(error: unknown): boolean {
  return error instanceof Error && ["AbortError", "SupersededAnswerError"].includes(error.name);
}

/**
 * Call once the answer's stream has ended. Saves the answer, or marks it failed and throws for the
 * route to report unless `isEndedByLearner`. The confirmation is saved as the answer only when the
 * model acted without words; it comes back when it was.
 */
export async function finishTutorAnswer({
  confirmation,
  run,
}: {
  confirmation: string | null;
  run: TutorAnswerRun;
}): Promise<{ confirmation: string | null; saved: string }> {
  const { target } = run;

  try {
    const finished = await readCompletion({ confirmation, run });
    const result = await completeLessonQuestionAnswer({ ...finished.completion, ...target });

    if (result.status !== "updated") {
      throw new SupersededAnswerError(`Lesson question answer was not persisted: ${result.status}`);
    }

    const saved = replaceEmDashes(finished.completion.answer);

    return {
      confirmation: finished.confirmation,
      saved: run.reader ? inReadingScript({ ...run.reader, text: saved }) : saved,
    };
  } catch (error) {
    await failLessonQuestionAnswer({
      answerShown: confirmation !== null || run.answer.wroteWords(),
      questionId: target.questionId,
      revision: target.revision,
    });

    throw error;
  }
}

/** Call after `finishTutorAnswer`: the answer is saved by then, so a failure is a warning and changes nothing. */
export async function rememberTutorAnswer(target: TutorAnswerTarget): Promise<MemoryChange[]> {
  if (target.shareAnswer || target.teachingRequested) {
    return [];
  }

  const { data, error } = await safeAsync(() =>
    rememberLessonQuestionAnswer({ questionId: target.questionId }),
  );

  if (error) {
    logWarning("[Lesson Question Memory Error]", { error, questionId: target.questionId });
    return [];
  }

  return data;
}
