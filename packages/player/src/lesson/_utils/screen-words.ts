import { type PlayableTeachingStep } from "@zoonk/core/lesson-player/playable-lesson";
import { getAskedLine, getProblem } from "../../activities/_utils/hands-on-tools";
import { BOARD_WORK_KEY, getAskedSituation } from "../drawn/drawn-board-state";
import { getSituations } from "../drawn/situation";
import { type LessonPlayerState } from "../lesson-player-state";
import { type PlayableLibraryStep } from "../lesson-player-types";
import { isDrawnBoard } from "./drawn-steps";
import { splitQuestionData } from "./lesson-aside";
import { exerciseDraft, practicePlace } from "./lesson-place";

/** What a screen says, in order. */
export type ScreenWords = {
  /** The app's own words around it. */
  isApp?: boolean;
  /** Set where it isn't the lesson's own. */
  language?: string;
  /** Part of the sentence the next words end, so there's no pause after it. */
  runsOn?: boolean;
  text: string;
};

type Part = ScreenWords | string | null | undefined;

function askedOf(question: string): string {
  return splitQuestionData(question).question;
}

function getActivityWords(
  step: Extract<PlayableTeachingStep, { kind: "activity" }>,
  state: LessonPlayerState,
): Part[] {
  const { content } = step;

  if (content.practice && practicePlace(state, step)?.view === "bridge") {
    return [content.practice.bridge.title, content.practice.bridge.text];
  }

  if (isDrawnBoard(step)) {
    const situations = getSituations(step.content.fields);
    const work = exerciseDraft(state, step.id)?.work?.[BOARD_WORK_KEY];
    const asked = getAskedSituation({ isDone: step.id in state.results, situations, work });
    const isSaidByAsk = situations.some(({ ask }) => ask === content.prompt);
    return [isSaidByAsk ? null : content.prompt, asked?.text, asked?.ask];
  }

  return [getProblem(content, state.steps), askedOf(getAskedLine(content))];
}

function getParts(step: PlayableTeachingStep, state: LessonPlayerState): Part[] {
  switch (step.kind) {
    case "activity":
      return getActivityWords(step, state);
    case "check":
    case "typedAnswer":
      return [step.content.context, askedOf(step.content.question)];
    case "explanation": {
      const { drawn, text, title } = step.content;
      return [title, drawn?.text ?? text, drawn?.kind === "try" ? drawn.ask : null];
    }
    case "hook":
      return [
        step.content.variant === "guess" ? askedOf(step.content.question) : step.content.text,
      ];
    case "spokenAnswer": {
      const { language, prompt, targetText, translation } = step.content;

      return step.fromMemory
        ? [translation ?? prompt]
        : [{ language, text: targetText }, translation === targetText ? null : translation];
    }
    case "summary":
      return step.content.ideas.map((idea) => idea.text);
    case "workedExample": {
      const { problem, steps, title } = step.content;
      const [first] = steps;
      return [title, problem, first?.text, first?.math && `$$${first.math}$$`];
    }
    default:
      return step satisfies never;
  }
}

/**
 * What a screen that teaches or asks says before its answers. Its picture, table and code are left
 * for the learner to open, since each says what it is.
 */
export function getScreenWords(
  step: Exclude<PlayableLibraryStep, { exercise: unknown }>,
  state: LessonPlayerState,
): ScreenWords[] {
  return getParts(step, state)
    .map((part) => (typeof part === "string" ? { text: part } : part))
    .filter((part): part is ScreenWords => Boolean(part?.text));
}
