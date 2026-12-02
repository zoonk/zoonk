import { type PlayableLibraryStep } from "@zoonk/core/lesson-player/playable-lesson";
import { type ActivityAnswer } from "@zoonk/core/library/activities/activity-answer-schema";
import { getActivityExpected } from "@zoonk/core/library/activities/activity-expected";
import { type ActivityExpectedAnswer } from "@zoonk/core/library/activities/activity-expected-answer";
import { type ActivityStepContent } from "@zoonk/core/library/activities/activity-templates";
import { findMoleculeStructure } from "@zoonk/core/library/activities/templates/_utils/molecule-structure";
import { parseStepContent } from "@zoonk/core/library/steps/contract/step-contract";
import { segmentArrangeWords } from "@zoonk/core/player/contracts/arrange-words-answers";
import { type LessonPlayerAnswer, type PlayableLanguageStep } from "../lesson/lesson-player-types";

const PITCH_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"] as const;

function patternSolution(content: ActivityStepContent): string | null {
  const { fields } = content;
  return "solution" in fields && typeof fields.solution === "string" ? fields.solution : null;
}

function interactionAnswer({
  content,
  expected,
}: {
  content: ActivityStepContent;
  expected: ActivityExpectedAnswer;
}): ActivityAnswer | null {
  switch (expected.kind) {
    case "assignment":
    case "curveShift":
    case "grid":
    case "links":
    case "order":
    case "output":
    case "selection":
      return expected;
    case "formula":
    case "regex": {
      const pattern = patternSolution(content);
      return pattern === null ? null : { kind: "pattern", pattern };
    }
    case "pitchClasses":
      return {
        kind: "notes",
        notes: expected.pitchClasses.map((pitch) => PITCH_NAMES[pitch] ?? "C"),
      };
    case "rhythm":
      return { kind: "rhythm", tapTimesMs: expected.tapTimesMs };
    case "rows":
      return { columns: expected.columns, kind: "rows", rows: expected.rows };
    case "molecule": {
      const built = findMoleculeStructure(expected.elements);
      return built ? { atoms: [...built.atoms], bonds: [...built.bonds], kind: "molecule" } : null;
    }
    default:
      return null;
  }
}

function builtSentence(step: PlayableLanguageStep): string[] | null {
  const { sentence } = step.exercise;

  if (!sentence || (step.kind !== "listening" && step.kind !== "reading")) {
    return null;
  }

  return segmentArrangeWords({
    kind: step.kind,
    text: step.kind === "listening" ? sentence.translation : sentence.sentence,
  });
}

/** A word-bank step's answer: the lesson's own, or with `missed` one word out of place. */
function languageAnswer(step: PlayableLanguageStep, missed: boolean): LessonPlayerAnswer | null {
  if (step.kind === "fillBlank") {
    const { answers } = parseStepContent("fillBlank", step.exercise.content);
    const other = step.exercise.fillBlankOptions.find((option) => !answers.includes(option.word));

    if (missed && !other) {
      return null;
    }

    return {
      kind: "fillBlank",
      userAnswers: missed && other ? [other.word, ...answers.slice(1)] : answers,
    };
  }

  const words = builtSentence(step);

  if (!words || (step.kind !== "listening" && step.kind !== "reading")) {
    return null;
  }

  const [first = "", second = "", ...rest] = words;
  return { arrangedWords: missed ? [second, first, ...rest] : words, kind: step.kind };
}

function activityAnswer(content: ActivityStepContent): ActivityAnswer | null {
  const expected = getActivityExpected(content);

  return expected?.kind === "interaction"
    ? interactionAnswer({ content, expected: expected.answer })
    : expected;
}

export function rightAnswer(step: PlayableLibraryStep): LessonPlayerAnswer | null {
  if ("exercise" in step) {
    return languageAnswer(step, false);
  }

  if (step.kind === "activity") {
    const answer = activityAnswer(step.content);
    return answer ? { answer, kind: "activity" } : null;
  }

  if (step.kind === "typedAnswer") {
    return { kind: "typedAnswer", text: step.content.sampleAnswer };
  }

  if (step.kind === "check") {
    const correct = step.content.options.find((option) => option.isCorrect);
    return correct ? { kind: "check", optionId: correct.id } : null;
  }

  if (step.kind === "hook" && step.content.variant === "guess") {
    const correct = step.content.options.find((option) => option.isCorrect);
    return correct ? { kind: "hook", optionId: correct.id } : null;
  }

  return null;
}

function missedInteraction(answer: ActivityAnswer): ActivityAnswer | null {
  switch (answer.kind) {
    case "assignment": {
      const keys = Object.keys(answer.pairs);
      const values = Object.values(answer.pairs);
      const turned = [...values.slice(1), ...values.slice(0, 1)];

      return {
        kind: "assignment",
        pairs: Object.fromEntries(keys.map((key, index) => [key, turned[index] ?? ""])),
      };
    }
    case "curveShift":
      return { ...answer, direction: answer.direction === "left" ? "right" : "left" };
    case "grid":
      return { cells: answer.cells.slice(1), kind: "grid" };
    case "links":
      return { kind: "links", links: answer.links.slice(1) };
    case "notes":
      return { kind: "notes", notes: answer.notes.slice(1) };
    case "numeric":
      return { kind: "numeric", value: answer.value * 3 + 1 };
    case "order":
      return { ids: [...answer.ids.slice(1), ...answer.ids.slice(0, 1)], kind: "order" };
    case "output":
      return { kind: "output", output: "0" };
    case "pattern":
      return { kind: "pattern", pattern: "1" };
    case "rhythm":
      return { kind: "rhythm", tapTimesMs: answer.tapTimesMs.slice(1) };
    case "rows":
      return { ...answer, rows: answer.rows.slice(1) };
    case "selection":
      return { ids: answer.ids.slice(1), kind: "selection" };
    case "molecule": {
      const [bond, ...bonds] = answer.bonds;
      const weaker = bond && bond.order > 1 ? [{ ...bond, order: bond.order - 1 }] : [];
      return { ...answer, bonds: [...weaker, ...bonds] };
    }
    case "choice":
      return null;
    default:
      return null;
  }
}

/** A template whose answer is one pick has no part to drop: its miss is another pick. */
function missedPick(content: ActivityStepContent): ActivityAnswer | null {
  if (content.template === "dialogueSimulator") {
    const other = content.fields.replies.find((reply) => !reply.isBest);
    return other ? { ids: [other.id], kind: "selection" } : null;
  }

  if (content.template === "argumentBuilder") {
    const weak = content.fields.evidence.find((item) => !item.isStrong);
    const strong = content.fields.reasoning.find((item) => item.isStrong);

    return weak && strong ? { ids: [weak.id, strong.id], kind: "selection" } : null;
  }

  if (content.template === "codeTracer") {
    const right = activityAnswer(content);
    const taken = right?.kind === "assignment" ? right.pairs["0"] : null;
    const other = content.fields.pauses[0]?.options.find((option) => option.id !== taken);

    return right?.kind === "assignment" && other
      ? { kind: "assignment", pairs: { ...right.pairs, "0": other.id } }
      : null;
  }

  return null;
}

/** An activity's answer that the check marks wrong, as the preview's miss and the native apps' board sweeps hold it. */
export function missedActivity(content: ActivityStepContent): ActivityAnswer | null {
  if (content.check.kind === "choice") {
    const wrong = content.check.options.find((option) => !option.isCorrect);
    return wrong ? { kind: "choice", optionId: wrong.id } : null;
  }

  const pick = missedPick(content);

  if (pick) {
    return pick;
  }

  const right = activityAnswer(content);
  return right ? missedInteraction(right) : null;
}

/** An answer the check marks wrong, close to the right one where the kind has parts. */
export function missedAnswer(step: PlayableLibraryStep): LessonPlayerAnswer | null {
  if ("exercise" in step) {
    return languageAnswer(step, true);
  }

  if (step.kind === "activity") {
    const answer = missedActivity(step.content);
    return answer ? { answer, kind: "activity" } : null;
  }

  if (step.kind === "typedAnswer") {
    return { kind: "typedAnswer", text: step.content.sampleAnswer.split(" ").slice(2).join(" ") };
  }

  if (step.kind === "check") {
    const wrong = step.content.options.find((option) => !option.isCorrect);
    return wrong ? { kind: "check", optionId: wrong.id } : null;
  }

  if (step.kind === "hook" && step.content.variant === "guess") {
    const wrong = step.content.options.find((option) => !option.isCorrect);
    return wrong ? { kind: "hook", optionId: wrong.id } : null;
  }

  return null;
}
