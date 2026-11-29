import "server-only";
import { explainWrongAnswer } from "@zoonk/ai/tasks/grading/explain-wrong-answer";
import { matchTypedAnswer, normalizeTypedAnswer } from "@zoonk/ai/tasks/grading/typed-answer-match";
import { claimAssist } from "../../entitlements/claim-usage";
import { type RefusedUsage } from "../../entitlements/contract";
import { getSession } from "../../users/get-session";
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
  const session = await getSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  if (!normalizeTypedAnswer(answer) || answer.length > MAX_EXPLAINED_ANSWER_LENGTH) {
    return { status: "invalid" };
  }

  const context = await getOpenAnswerContext({ target, userId: session.user.id });

  if (!context) {
    return { status: "notFound" };
  }

  const { language } = context;

  if (matchTypedAnswer({ acceptedAnswers: context.acceptedAnswers, answer }).kind === "exact") {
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

  const usage = await claimAssist();

  if (usage.status !== "allowed") {
    return usage;
  }

  const { data, provenance } = await explainWrongAnswer({
    analytics: { contentScope: "shared", distinctId: session.user.id },
    answer,
    correctAnswer: context.sampleAnswer,
    country: context.country,
    keyPoints: context.keyPoints,
    language,
    question: context.context ? `${context.context}\n\n${context.question}` : context.question,
    targetLanguage: context.targetLanguage,
  });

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
