import "server-only";
import {
  type LessonQuestionAnswerCompletion,
  streamLessonQuestionAnswer,
} from "@zoonk/ai/tasks/lessons/lesson-question";
import { type PlanScopeContext } from "@zoonk/ai/tasks/lessons/lesson-question-context";
import { type QuestionKind, joinStepTexts } from "@zoonk/ai/tasks/tutor/answer-kind";
import { streamGoalTutorAnswer } from "@zoonk/ai/tasks/tutor/goal-tutor";
import {
  type GoalTutorAppToolRequest,
  type GoalTutorAppToolResult,
  type UnmetRequestKind,
} from "@zoonk/ai/tasks/tutor/goal-tutor-cards";
import {
  type GoalTutorLookUpRequest,
  type GoalTutorLookUpResult,
} from "@zoonk/ai/tasks/tutor/goal-tutor-lookup";
import { listGoalTutorPages } from "@zoonk/ai/tasks/tutor/goal-tutor-pages";
import { safeAsync } from "@zoonk/utils/error";
import { logWarning } from "@zoonk/utils/logger";
import { keepAllowedMarkdownLinks } from "@zoonk/utils/markdown-links";
import { inReadingScript } from "@zoonk/utils/reading-script";
import { replaceEmDashes } from "@zoonk/utils/string";
import { type MemoryChange } from "../memory/memory-contract";
import { type PlanChangeView } from "../plans/plan-view-contract";
import { createChangeTools } from "./_utils/change-tools";
import { getLessonScreen } from "./_utils/lesson-screen";
import { toAppToolResult } from "./_utils/tutor-app-tool-result";
import { isGoalTutorAnswer } from "./_utils/tutor-model";
import { type TutorReader } from "./_utils/tutor-reader";
import {
  type claimLessonQuestionAnswer,
  completeLessonQuestionAnswer,
  failLessonQuestionAnswer,
  rememberLessonQuestionAnswer,
} from "./answer-lifecycle";
import { lookUpTutorData } from "./look-up-tutor-data";
import { offerTutorTool } from "./offer-tutor-tool";
import { type TeachingChangeView, type TutorFigureView } from "./teaching-change-contract";
import { createAnswerLinks } from "./tutor-app-links";
import { type TutorToolOffer } from "./tutor-tool-offer-contract";

const EMPTY_ANSWER_MESSAGE = "AI provider returned an empty lesson question answer";

type ClaimedAnswer = Extract<
  Awaited<ReturnType<typeof claimLessonQuestionAnswer>>,
  { status: "ready" }
>["claim"];

type AnswerGeneration =
  | ReturnType<typeof streamGoalTutorAnswer>
  | ReturnType<typeof streamLessonQuestionAnswer>;

type TutorAnswerTarget = { questionId: string; revision: number; shareAnswer: boolean };

export type TutorAnswerRun = {
  answer: AnswerGeneration;
  confirmationLanguage: string | null;
  /** The drawings the answer started, each sent to the client when its tool returns. */
  figures: TutorFigureView[];
  /** No answer saves an app link nobody checked. */
  keepLinks: (markdown: string) => string;
  offers: TutorToolOffer[];
  proposals: { change: PlanChangeView; replaced: string[] }[];
  /** Streamed text is written in this reader's script (`createReadingScriptReplacer`). */
  reader: TutorReader | null;
  target: TutorAnswerTarget;
  teachingChanges: TeachingChangeView[];
  /** The learner wrote the question, so its answer's kind is kept for their suggestions. */
  typed: boolean;
  /** Requests nothing in the app can make true, counted for staff. */
  unmet: UnmetRequestKind[];
};

function toTarget(claim: ClaimedAnswer): TutorAnswerTarget {
  return { questionId: claim.questionId, revision: claim.revision, shareAnswer: claim.shareAnswer };
}

function startGoalTutorAnswer(
  claim: ClaimedAnswer & { contextSnapshot: PlanScopeContext },
): TutorAnswerRun {
  const { contextSnapshot } = claim;
  const offers: TutorToolOffer[] = [];

  const { countUnmet, draw, figures, proposals, proposeChange, teachingChanges, unmet } =
    createChangeTools({ questionId: claim.questionId, revision: claim.revision });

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
      countUnmetRequest: countUnmet,
      draw,
      learnerMemory: claim.learnerMemory,
      learnerNames: claim.learnerNames,
      learnerNeeds: claim.learnerNeeds,
      links,
      lookUp,
      offerAppTool,
      practitioner: claim.practitioner,
      priorTurns: claim.priorTurns,
      proposeChange,
      question: claim.question,
    }),
    confirmationLanguage: contextSnapshot.language,
    figures,
    keepLinks: (markdown) => checkLinks(markdown).markdown,
    offers,
    proposals,
    reader: claim.reader,
    target: toTarget(claim),
    teachingChanges,
    typed: claim.typed,
    unmet,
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
    }),
    confirmationLanguage: null,
    figures: [],
    keepLinks: keepWebLinks,
    offers: [],
    proposals: [],
    reader: claim.reader,
    target: toTarget(claim),
    teachingChanges: [],
    typed: false,
    unmet: [],
  };
}

async function readCompletion({
  confirmation,
  run,
}: {
  confirmation: string | null;
  run: TutorAnswerRun;
}): Promise<{
  completion: LessonQuestionAnswerCompletion & { kind: QuestionKind | null };
  confirmation: string | null;
}> {
  const { generation, provenance } = run.answer;
  const [finalStep, steps] = await Promise.all([generation.finalStep, generation.steps]);

  // An answer's last step always writes (its tools are off), so one that ends on a tool call was
  // cut off: a provider error after a tool step leaves no error on the step before it.
  const failed = finalStep.finishReason === "error" || finalStep.finishReason === "tool-calls";
  const { kind, text: words } = joinStepTexts(steps);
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
      kind: run.typed ? kind : null,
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

/**
 * A request a card answers (a plan or teaching change, saved only on Apply) or the device already
 * sets is no fact about the learner to keep, and "Memory updated" would read as a change made.
 */
function isHandledElsewhere(run: Pick<TutorAnswerRun, "proposals" | "teachingChanges" | "unmet">) {
  return (
    run.proposals.length > 0 ||
    run.teachingChanges.length > 0 ||
    run.unmet.includes("deviceSetting")
  );
}

/** Call after `finishTutorAnswer`: the answer is saved by then, so a failure is a warning and changes nothing. */
export async function rememberTutorAnswer(
  run: Pick<TutorAnswerRun, "proposals" | "target" | "teachingChanges" | "unmet">,
): Promise<MemoryChange[]> {
  const { target } = run;

  if (target.shareAnswer || isHandledElsewhere(run)) {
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
