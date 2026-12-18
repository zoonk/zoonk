import { isSituationStep } from "@zoonk/core/lesson-player/lesson-run";
import { type PlayerLessonOrder } from "@zoonk/core/profile/lens/lens-contract";
import {
  type LessonPlayerAnswer,
  type PlayableLanguageStep,
  type PlayableLibraryStep,
} from "../lesson-player-types";

type StepKind = PlayableLibraryStep["kind"];

const READ_KINDS = new Set<StepKind>([
  "alphabet",
  "explanation",
  "summary",
  "vocabulary",
  "workedExample",
]);

const EXPLAINING_KINDS = new Set<StepKind>(["explanation", "workedExample"]);

const QUESTION_KINDS = new Set<StepKind>(["activity", "check", "typedAnswer"]);

const WORD_BANK_KINDS = new Set<StepKind>(["fillBlank", "listening", "reading", "reply"]);

export function isSolution(answer: LessonPlayerAnswer | undefined) {
  return answer?.kind === "activity" && answer.answer.kind === "revealed";
}

export function isReadStep(step: PlayableLibraryStep): boolean {
  if (step.kind === "hook") {
    return step.content.variant === "text";
  }

  if (step.kind === "simulation") {
    return step.content.screen.kind === "wayBack" || step.content.screen.kind === "rule";
  }

  return READ_KINDS.has(step.kind);
}

/** The learner's own rule in a situation: never graded, it shows what the sentence gives as it's built. */
export function isSituationRule(step: PlayableLibraryStep): boolean {
  return step.kind === "activity" && step.content.template === "slots" && isSituationStep(step);
}

/** A rule whose every part comes prefilled is a sentence already, which the learner can keep as it is. */
export function getPrefilledRule(step: PlayableLibraryStep): LessonPlayerAnswer | null {
  if (step.kind !== "activity" || step.content.template !== "slots" || !isSituationRule(step)) {
    return null;
  }

  const ids = step.content.fields.slots.map((slot) => slot.initial);

  return ids.every((id) => id !== undefined)
    ? { answer: { ids, kind: "selection" }, kind: "activity" }
    : null;
}

export function isLanguageStep(step: PlayableLibraryStep): step is PlayableLanguageStep {
  return "exercise" in step;
}

type Answered = { answer: LessonPlayerAnswer | undefined; step: PlayableLibraryStep };

export function givenSpokenMode({ answer, step }: Answered) {
  if (step.kind !== "spokenAnswer") {
    return null;
  }

  if (answer?.kind === "spokenAnswer" && answer.text !== "") {
    return "type";
  }

  return answer?.kind === "listening" && step.listening ? "listen" : null;
}

export function hasWordBank(step: PlayableLibraryStep): boolean {
  return WORD_BANK_KINDS.has(step.kind);
}

export function canSelfCorrect({ answer, step }: Answered): boolean {
  return hasWordBank(step) || givenSpokenMode({ answer, step }) === "listen";
}

export function isQuestionStep(step: PlayableLibraryStep): boolean {
  return QUESTION_KINDS.has(step.kind);
}

export function isServerGradedAnswer({
  answer,
  isCorrect,
  step,
}: {
  answer: LessonPlayerAnswer;
  isCorrect: boolean | undefined;
  step: PlayableLibraryStep;
}): boolean {
  const ordersPending =
    (isLanguageStep(step) && step.exercise.sentence?.ordersPending) ||
    (step.kind === "spokenAnswer" && step.listening?.sentence?.ordersPending);

  // A reply no listed answer matches may still be right where it was sent, which only the server judges.
  return (
    step.kind === "typedAnswer" ||
    (step.kind === "spokenAnswer" && answer.kind === "spokenAnswer") ||
    (isCorrect === false && answer.kind === "reply") ||
    (isCorrect === false &&
      (answer.kind === "reading" || answer.kind === "listening") &&
      ordersPending === true)
  );
}

function isOtherSkill(a: PlayableLibraryStep, b: PlayableLibraryStep): boolean {
  return a.skillId !== null && b.skillId !== null && a.skillId !== b.skillId;
}

export function getExplanationsAfter({
  position,
  queue,
  steps,
}: {
  position: number;
  queue: string[];
  steps: Record<string, PlayableLibraryStep>;
}): string[] {
  const question = steps[queue[position] ?? ""];
  const following = queue.slice(position + 1);

  const firstOther = following.findIndex((id) => {
    const step = steps[id];
    return !step || !EXPLAINING_KINDS.has(step.kind) || (question && isOtherSkill(question, step));
  });

  return firstOther === -1 ? following : following.slice(0, firstOther);
}

export function getQuickCheckQueue({
  firstVerdicts,
  queue,
  steps,
}: {
  firstVerdicts: Record<string, boolean>;
  queue: string[];
  steps: Record<string, PlayableLibraryStep>;
}): string[] {
  const checks = queue.filter((id) => steps[id]?.kind === "check" && firstVerdicts[id] !== true);
  return [...new Set(checks)];
}

function getExplainedPosition(step: PlayableLibraryStep | undefined): number | null {
  if (step?.kind !== "explanation" && step?.kind !== "workedExample") {
    return null;
  }

  return step.content.explains ?? null;
}

function getLinkedGroups({
  ids,
  steps,
}: {
  ids: readonly string[];
  steps: Record<string, PlayableLibraryStep>;
}): Map<string, string[]> {
  const byPosition = new Map<number, string>();

  for (const id of ids) {
    const step = steps[id];

    if (step && !byPosition.has(step.position)) {
      byPosition.set(step.position, id);
    }
  }

  const groups = new Map<string, string[]>();

  for (const id of new Set(ids)) {
    const position = getExplainedPosition(steps[id]);
    const decision = position === null ? undefined : byPosition.get(position);

    if (decision && decision !== id) {
      groups.set(decision, [...(groups.get(decision) ?? []), id]);
    }
  }

  return groups;
}

/**
 * Plays each decision's linked explanations right before it (Explain first) or right after it (Try
 * it myself). Screens without a link, and links whose decision isn't in `ids`, stay where they are.
 */
export function arrangeQueue({
  ids,
  order,
  steps,
}: {
  ids: readonly string[];
  order: PlayerLessonOrder["value"];
  steps: Record<string, PlayableLibraryStep>;
}): string[] {
  const groups = getLinkedGroups({ ids, steps });
  const linked = new Set([...groups.values()].flat());
  const placed = new Set<string>();

  return ids.flatMap((id) => {
    const group = groups.get(id);

    if (linked.has(id)) {
      return [];
    }

    if (!group || placed.has(id)) {
      return [id];
    }

    placed.add(id);
    return order === "explainFirst" ? [...group, id] : [id, ...group];
  });
}

export function hasLinkedExplanations({
  ids,
  steps,
}: {
  ids: readonly string[];
  steps: Record<string, PlayableLibraryStep>;
}): boolean {
  return getLinkedGroups({ ids, steps }).size > 0;
}

export function getLinkedStepIds({
  ids,
  steps,
}: {
  ids: readonly string[];
  steps: Record<string, PlayableLibraryStep>;
}): Set<string> {
  const groups = getLinkedGroups({ ids, steps });
  return new Set([...groups.keys(), ...[...groups.values()].flat()]);
}
