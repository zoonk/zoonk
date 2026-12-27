import { type LessonStepAnswer } from "@zoonk/core/lesson-player/contract";
import { type PlayableLibraryStep } from "@zoonk/core/lesson-player/playable-lesson";
import {
  type ActivityStepContent,
  type ActivityTemplateId,
} from "@zoonk/core/library/activities/activity-templates";

/**
 * The tools a lesson outside languages practices with. Nothing a learner tries on one counts
 * against them: a try that doesn't work stays on the tool, says what to change and is never sent.
 */
const HANDS_ON_TOOLS: ReadonlySet<ActivityTemplateId> = new Set<ActivityTemplateId>([
  "chartReader",
  "codeRunner",
  "codeTracer",
  "findError",
  "formulaModel",
  "keyboardFretboard",
  "mapExplorer",
  "matchPairs",
  "notationPlayer",
  "patternTester",
  "processOrder",
  "rhythmTapper",
  "shortWriting",
  "sketch",
  "speak",
  "sqlPlayground",
  "timeline",
]);

export function isHandsOn({ practice, template }: ActivityStepContent): boolean {
  return practice !== undefined && HANDS_ON_TOOLS.has(template);
}

/** Each does something by itself: a program runs, a tune plays. */
const SHOWN_FIRST: ReadonlySet<ActivityTemplateId> = new Set<ActivityTemplateId>([
  "codeRunner",
  "notationPlayer",
  "rhythmTapper",
]);

/**
 * Whether the learner first watches or hears the tool do something (a program run, a chord sound).
 * With nothing to show, a screen before the work would only say the same thing twice.
 */
export function isShownFirst(content: ActivityStepContent): boolean {
  if (!isHandsOn(content)) {
    return content.practice !== undefined;
  }

  if (content.template === "chartReader") {
    return content.fields.spans.length > 1;
  }

  if (content.template === "keyboardFretboard") {
    const { byEar, start } = content.fields;
    return !byEar && start !== undefined;
  }

  return SHOWN_FIRST.has(content.template);
}

/** Whether touching one thing on the screen is the whole answer, so nothing waits for a Check. */
export function answersOnTouch(content: ActivityStepContent): boolean {
  if (!isHandsOn(content)) {
    return false;
  }

  if (content.check.kind === "choice" || content.template === "findError") {
    return true;
  }

  return content.template === "mapExplorer" && content.fields.target?.count === 1;
}

/** A tool with a question about it asks only that: its own instruction would be a second one. */
export function asksItsQuestion(content: ActivityStepContent): boolean {
  return (
    isHandsOn(content) && (content.check.kind === "choice" || content.check.kind === "numeric")
  );
}

/** What the learner has to know to do the work, over the line that asks for it. */
export function getProblem(content: ActivityStepContent): string | undefined {
  if (content.template === "findError") {
    return content.fields.problem;
  }

  if (content.template === "patternTester") {
    return content.fields.task;
  }

  if (content.template === "shortWriting" || content.template === "speak") {
    return content.fields.situation;
  }

  return isShownFirst(content) ? undefined : content.practice?.bridge.text;
}

/**
 * Whether what was checked is only a try. A solution the learner asked to see isn't one, and neither
 * is an answer with no right or wrong (`checked` false), such as a message in their own words.
 */
export function isMissedTry({
  answer,
  graded,
  step,
}: {
  answer: LessonStepAnswer;
  graded: { checked?: false; isCorrect: boolean };
  step: PlayableLibraryStep;
}): boolean {
  return (
    !graded.isCorrect &&
    graded.checked !== false &&
    step.kind === "activity" &&
    isHandsOn(step.content) &&
    answer.kind === "activity" &&
    answer.answer.kind !== "revealed"
  );
}
