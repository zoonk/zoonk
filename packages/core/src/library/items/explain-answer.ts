import "server-only";
import { explainWrongAnswer } from "@zoonk/ai/tasks/grading/explain-wrong-answer";
import { matchTypedAnswer, toTypedAnswerKey } from "@zoonk/ai/tasks/grading/typed-answer-match";
import { type RefusedUsage } from "../../entitlements/contract";
import { runMetered } from "../../entitlements/run-metered";
import { toLearnerScope } from "../../learner/_utils/learner-scope";
import { getLearnerSession } from "../../users/get-session";
import { stepOpensHere } from "../_utils/opens-here";
import { getOpenAnswerContext } from "./_utils/open-answer-context";
import {
  type AnswerExplanationTarget,
  findAnswerExplanation,
  saveAnswerExplanation,
} from "./answer-explanations";

const MAX_EXPLAINED_ANSWER_LENGTH = 1000;

type ExplainAnswerResult =
  | { status: "unauthorized" }
  | { status: "invalid" }
  | { status: "notFound" }
  | { status: "correct" }
  | RefusedUsage
  | { status: "explained"; explanation: string; explanationId: string; reused: boolean };

export async function explainAnswer({
  answer,
  target,
}: {
  answer: string;
  target: AnswerExplanationTarget;
}): Promise<ExplainAnswerResult> {
  const session = await getLearnerSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  if (!toTypedAnswerKey(answer) || answer.length > MAX_EXPLAINED_ANSWER_LENGTH) {
    return { status: "invalid" };
  }

  const learner = toLearnerScope(session);
  const context = await getOpenAnswerContext({ target, userId: learner.userId });

  if (!context || ("stepId" in target && !(await stepOpensHere(learner, target.stepId)))) {
    return { status: "notFound" };
  }

  const { language } = context;

  const match = matchTypedAnswer({
    acceptedAnswers: context.acceptedAnswers,
    answer,
    language: context.targetLanguage ?? language,
  });

  if (match.kind === "exact") {
    return { status: "correct" };
  }

  const stored = await findAnswerExplanation({ answer, language, target });

  if (stored) {
    return {
      explanation: stored.explanation,
      explanationId: stored.id,
      reused: true,
      status: "explained",
    };
  }

  const result = await runMetered({
    kind: "assist",
    run: () =>
      explainWrongAnswer({
        analytics: {
          contentScope: context.isPrivate ? "personal" : "shared",
          distinctId: session.user.id,
        },
        answer,
        correctAnswer: context.sampleAnswer,
        country: context.country,
        keyPoints: context.keyPoints,
        language,
        question: context.context ? `${context.context}\n\n${context.question}` : context.question,
        targetLanguage: context.targetLanguage,
      }),
    subject: { language: context.targetLanguage },
  });

  if (result.status !== "ready") {
    return result;
  }

  const { data, provenance } = result.value;

  const saved = await saveAnswerExplanation({
    answer,
    explanation: data.explanation,
    language,
    provenance,
    target,
    targetContent: context.storedContent,
  });

  if (!saved) {
    return { status: "notFound" };
  }

  return {
    explanation: saved.explanation,
    explanationId: saved.id,
    reused: false,
    status: "explained",
  };
}
