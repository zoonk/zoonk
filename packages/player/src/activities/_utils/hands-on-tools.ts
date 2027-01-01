import { type LessonStepAnswer } from "@zoonk/core/lesson-player/contract";
import { type PlayableLibraryStep } from "@zoonk/core/lesson-player/playable-lesson";
import {
  type ActivityStepContent,
  type ActivityTemplateId,
} from "@zoonk/core/library/activities/activity-templates";

/** The lesson's screens, by id. */
type LessonSteps = Readonly<Record<string, PlayableLibraryStep>>;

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

/** A tune or a rhythm is another one on each try, so hearing the lesson's own isn't hearing it. */
const NEW_EACH_TIME: ReadonlySet<ActivityTemplateId> = new Set<ActivityTemplateId>([
  "notationPlayer",
  "rhythmTapper",
]);

/** Whether a screen of the lesson's own already has this tool do its thing for the learner to watch. */
function isShownByLesson(template: ActivityTemplateId, steps: LessonSteps): boolean {
  return Object.values(steps).some(
    (step) =>
      step.kind === "explanation" &&
      step.content.drawn?.kind === "tool" &&
      step.content.explore?.template === template,
  );
}

/**
 * Whether the learner first watches or hears the tool do something (a program run, a chord sound).
 * With nothing to show, or once the lesson showed it, a screen before the work would only say the
 * same thing twice.
 */
export function isShownFirst(content: ActivityStepContent, steps: LessonSteps): boolean {
  if (!isHandsOn(content)) {
    return content.practice !== undefined;
  }

  if (!NEW_EACH_TIME.has(content.template) && isShownByLesson(content.template, steps)) {
    return false;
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

/** The one line of a tool's screen that asks for something: its question's, or the tool's own. */
export function getAskedLine(content: ActivityStepContent): string {
  return asksItsQuestion(content) && "question" in content.check
    ? content.check.question
    : content.prompt;
}

/** What the learner has to know to do the work, over the line that asks for it. */
export function getProblem(content: ActivityStepContent, steps: LessonSteps): string | undefined {
  if (content.template === "findError") {
    return content.fields.problem;
  }

  if (content.template === "patternTester") {
    return content.fields.task;
  }

  if (content.template === "shortWriting" || content.template === "speak") {
    return content.fields.situation;
  }

  return isShownFirst(content, steps) ? undefined : content.practice?.bridge.text;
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
