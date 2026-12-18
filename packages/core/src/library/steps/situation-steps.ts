import {
  type LessonSpec,
  SIMULATION_TEMPLATE,
} from "@zoonk/ai/tasks/lesson-spec/lesson-spec-rules";
import { isJsonObject, parseJsonOrNull } from "@zoonk/utils/json";
import { type DrawnLesson, type DrawnScreen } from "../quality/drawn-screens";
import { reopenSimulation } from "../simulations/written-simulation";
import { getQuotableTexts, holdsQuote } from "./question-bases";
import { type ConvertedScreen } from "./written-screens";

type DecisionScreen = Extract<DrawnScreen, { kind: "decision" }>;

/**
 * A way back is its decision reopened with a new instruction, so it's written as the decision
 * itself before the lesson's checks read it.
 */
export function resolveWayBacks({
  lesson,
  spec,
}: {
  lesson: DrawnLesson;
  spec: LessonSpec;
}): DrawnLesson {
  const screens = lesson.screens.map((screen, index): DrawnScreen => {
    const decisionIndex = spec.screens[index]?.decision ?? null;
    const decision = decisionIndex === null ? undefined : lesson.screens[decisionIndex];

    if (screen.kind !== "wayBack" || !decision) {
      return screen;
    }

    if (decision.kind === "decision") {
      return { ...decision, instruction: screen.instruction };
    }

    if (decision.kind !== "activity") {
      return screen;
    }

    if (decision.template === SIMULATION_TEMPLATE) {
      const reopened = reopenSimulation(decision.content, { kind: "wayBack" });
      return reopened === null ? screen : { ...decision, content: reopened };
    }

    const content = parseJsonOrNull(decision.content);

    return isJsonObject(content)
      ? { ...decision, content: JSON.stringify({ ...content, prompt: screen.instruction }) }
      : screen;
  });

  return { ...lesson, screens };
}

type DecisionProblem = { problem: string };

function getQuoteProblem({
  lesson,
  option,
}: {
  lesson: DrawnLesson;
  option: DecisionScreen["options"][number];
}): string | null {
  const { quote } = option.consequence;

  if (!quote) {
    return `The quoted consequence of "${option.text}" has no quote: copy the one sentence of a teaching screen that applies to this move.`;
  }

  const quoted = lesson.screens[quote.screen - 1];

  const texts =
    quoted?.kind === "explanation" ||
    quoted?.kind === "hookText" ||
    quoted?.kind === "workedExample"
      ? getQuotableTexts({ ...quoted, visual: null })
      : [];

  return texts.length > 0 && holdsQuote({ quote: quote.quote, texts })
    ? null
    : `The consequence of "${option.text}" quotes "${quote.quote}", which isn't a sentence of screen ${quote.screen}: copy it character for character from an explanation or context screen, or quote the sentence that applies.`;
}

/**
 * A decision's consequences must be honest: one sound move, and every quoted consequence a sentence
 * of the lesson's own teaching screens. Lessons with official sources quote only.
 */
export function getDecisionProblems({
  lesson,
  quotedOnly,
  screen,
}: {
  lesson: DrawnLesson;
  quotedOnly: boolean;
  screen: DecisionScreen;
}): DecisionProblem[] {
  const sound = screen.options.filter((option) => option.isSound).length;

  const optionProblems = screen.options.flatMap((option) => {
    const { kind } = option.consequence;

    if (quotedOnly && kind !== "quoted") {
      return [
        `The consequence of "${option.text}" is ${kind}, but a lesson on official sources only quotes the sentence that applies.`,
      ];
    }

    const quoteProblem = kind === "quoted" ? getQuoteProblem({ lesson, option }) : null;
    return quoteProblem ? [quoteProblem] : [];
  });

  return [
    ...(sound === 1 ? [] : [`Has ${sound} sound moves; mark exactly one move as sound.`]),
    ...optionProblems,
  ].map((problem) => ({ problem }));
}

/**
 * When a decision's consequences still can't be proved after the fix, the learner still gets the
 * move as today's guess: the options, and the sound move's consequence as the one reveal.
 */
export function toFallbackGuess(
  screen: DecisionScreen,
): Extract<DrawnScreen, { kind: "hookGuess" }> {
  const sound = screen.options.find((option) => option.isSound) ?? screen.options[0];

  return {
    image: screen.image,
    kind: "hookGuess",
    options: screen.options.map((option) => ({ isCorrect: option === sound, text: option.text })),
    question: screen.instruction,
    reveal: sound?.consequence.text ?? "",
    visual: screen.visual,
  };
}

function withField(converted: ConvertedScreen, field: Record<string, unknown>): ConvertedScreen {
  return converted.ok ? { ...converted, content: { ...converted.content, ...field } } : converted;
}

/**
 * Marks the steps of a lesson's situation, by written index: `situation` on each acting step (and
 * `replays` on a way back), `explains` on an explanation of a decision. A `slots` activity in a
 * lesson with a decision is the learner's own rule, so it's marked too and never graded.
 * `toStoredLinks` turns those indexes into the positions the steps are saved at.
 */
export function linkSituationSteps({
  screens,
  spec,
}: {
  screens: readonly ConvertedScreen[];
  spec: LessonSpec;
}): ConvertedScreen[] {
  const decides = spec.screens.some((screen) => screen.kind === "decision");

  const isActing = (planned: LessonSpec["screens"][number] | undefined) =>
    planned?.kind === "decision" ||
    (decides && planned?.kind === "activity" && planned.activityTemplate === "slots");

  return screens.map((converted, index) => {
    const planned = spec.screens[index];
    const decision = planned?.decision ?? null;
    const decided = decision !== null && screens[decision]?.ok === true;

    // A situation's screens share its run, which leaves no verdict and reopens itself.
    if (converted.ok && converted.kind === "simulation") {
      return converted;
    }

    if (isActing(planned)) {
      return withField(converted, { situation: {} });
    }

    if (planned?.kind === "wayBack") {
      return decided
        ? withField(converted, { situation: { replays: decision } })
        : {
            ok: false,
            problems: ["Its decision couldn't be shown, so there's nothing to go back to."],
          };
    }

    const explaining = planned?.kind === "explanation" || planned?.kind === "workedExample";

    return explaining && decided ? withField(converted, { explains: decision }) : converted;
  });
}

/** Written indexes become stored positions; a link to a step that isn't saved is dropped. */
export function toStoredLinks({
  content,
  positions,
}: {
  content: object;
  positions: readonly (number | null)[];
}): object {
  if (!isJsonObject(content)) {
    return content;
  }

  const { explains, situation } = content;
  const linked: Record<string, unknown> = { ...content };

  if (typeof explains === "number") {
    const position = positions[explains] ?? null;

    if (position === null) {
      delete linked.explains;
    } else {
      linked.explains = position;
    }
  }

  if (isJsonObject(situation) && typeof situation.replays === "number") {
    const position = positions[situation.replays] ?? null;
    linked.situation = position === null ? {} : { replays: position };
  }

  return linked;
}
