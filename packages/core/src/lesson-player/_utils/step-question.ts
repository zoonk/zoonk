import { isCaseContent } from "../../library/steps/contract/simulation-content";
import { type SerializedStep } from "../../player/contracts/prepare-lesson-data";
import { type PlayableLibraryStep } from "../playable-lesson";

function joinContext(context: string | undefined, question: string): string {
  return context ? `${context}\n\n${question}` : question;
}

function getExerciseQuestion({ content, kind, sentence, word }: SerializedStep): string | null {
  switch (kind) {
    case "listening":
      return sentence?.sentence ?? null;
    case "reading":
      return sentence?.translation ?? null;
    case "translation":
      return word?.translation ?? null;
    case "alphabet":
    case "fillBlank":
    case "matchColumns":
    case "multipleChoice":
    case "vocabulary":
      return getContentQuestion(content);
    default:
      return null;
  }
}

/** Every app's text reads a run of underscores as a gap, never as emphasis. */
export const SHOWN_BLANK = "______";

function getContentQuestion(content: object): string | null {
  const question = "question" in content ? content.question : null;

  const template =
    "template" in content && typeof content.template === "string"
      ? content.template.replaceAll("[BLANK]", SHOWN_BLANK)
      : null;

  const context = "context" in content ? content.context : null;

  const text = [context, question ?? template].filter(
    (part): part is string => typeof part === "string" && part.length > 0,
  );

  return text.length > 0 ? text.join("\n\n") : null;
}

export function getStepQuestion(step: PlayableLibraryStep): string | null {
  if ("exercise" in step) {
    return getExerciseQuestion(step.exercise);
  }

  switch (step.kind) {
    case "check":
      return joinContext(step.content.context, step.content.question);
    case "typedAnswer":
      return joinContext(step.content.context, step.content.question);
    case "spokenAnswer":
      return `${step.content.prompt}\n\n${step.content.targetText}`;
    case "activity":
      return step.content.check.kind === "interaction"
        ? step.content.prompt
        : step.content.check.question;
    case "simulation": {
      if (isCaseContent(step.content)) {
        return null;
      }

      const { screen, situation } = step.content;

      return screen.kind === "twist"
        ? (situation.twists.find((twist) => twist.id === screen.twist)?.prompt ?? null)
        : null;
    }
    case "explanation":
    case "hook":
    case "summary":
    case "workedExample":
      return null;
    default:
      return null;
  }
}
