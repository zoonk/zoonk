import "server-only";
import { createHash } from "node:crypto";
import { type CreateLessonQuestionInput, type LessonQuestionContextInput } from "../contract";

const REQUEST_FINGERPRINT_VERSION = 1;

type LessonQuestionAnswer = Extract<LessonQuestionContextInput, { kind: "answer" }>["answer"];

function getAnswerFingerprint(answer: LessonQuestionAnswer): unknown[] {
  switch (answer.kind) {
    case "activity":
      return [answer.kind, answer.answer];
    case "challenge":
      return [answer.kind, answer.choiceIds];
    case "check":
      return [answer.kind, answer.optionId];
    case "simulation":
      return [answer.kind, answer.optionId ?? null, answer.choices ?? null];
    case "spokenAnswer":
    case "typedAnswer":
      return [answer.kind, answer.text];
    case "fillBlank":
      return [answer.kind, answer.userAnswers];
    case "listening":
    case "reading":
    case "reply":
      return [answer.kind, answer.arrangedWords];
    case "matchColumns":
      return [
        answer.kind,
        answer.mistakes,
        answer.userPairs.map((pair) => [pair.left, pair.right]),
      ];
    case "multipleChoice":
    case "translation":
      return [answer.kind, answer.selectedOptionId];
    default:
      return answer satisfies never;
  }
}

function getContextFingerprint(context: LessonQuestionContextInput): unknown[] {
  switch (context.kind) {
    case "answer":
      return [
        context.kind,
        context.stepId,
        context.stepNumber,
        getAnswerFingerprint(context.answer),
      ];
    case "lesson":
      return [context.kind, context.stepIds ?? []];
    case "step":
      return [context.kind, context.stepId, context.stepNumber];
    case "call":
    case "chapter":
    case "mock":
    case "plan":
    case "subject":
      return [context.kind];
    case "item":
      return [context.kind, context.answered, context.blockId ?? null];
    default:
      return context satisfies never;
  }
}

/** Fingerprint only normalized client input; changing curriculum snapshots must not change a retried turn's identity. */
export function getLessonQuestionRequestFingerprint(
  input: Omit<CreateLessonQuestionInput, "requestId">,
): string {
  const normalizedRequest = [
    REQUEST_FINGERPRINT_VERSION,
    input.question,
    getContextFingerprint(input.context),
    ...(input.suggestion ? [input.suggestion] : []),
    ...("mistakeId" in input.context && input.context.mistakeId ? [input.context.mistakeId] : []),
  ];

  return createHash("sha256").update(JSON.stringify(normalizedRequest)).digest("hex");
}
