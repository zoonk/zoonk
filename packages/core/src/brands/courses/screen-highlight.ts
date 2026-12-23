import {
  fitExampleQuote,
  isExampleQuote,
  isUnderlineQuote,
} from "@zoonk/ai/tasks/lesson-marks/mark-quotes";
import { type StepKind } from "@zoonk/db/enums";
import { type JsonObject } from "@zoonk/utils/json";

/** Which of a screen's texts can have a frame and an underline. */
export function getHighlightField(kind: StepKind): "problem" | "text" | null {
  if (kind === "explanation") {
    return "text";
  }

  return kind === "workedExample" ? "problem" : null;
}

export function readHighlightedText(kind: StepKind, content: JsonObject): string {
  const field = getHighlightField(kind);
  const text = field && content[field];
  return typeof text === "string" ? text : "";
}

/** A frame goes around whole sentences, so words picked inside one take all of it. */
export function toFramed(picked: string, text: string): string | null {
  const quote = fitExampleQuote({ quote: picked.trim(), text });
  return isExampleQuote({ quote, text }) ? quote : null;
}

export function toUnderlined(picked: string, text: string): string | null {
  const quote = picked.trim();
  return isUnderlineQuote({ quote, text }) ? quote : null;
}

/** A frame or an underline goes once the text no longer says what it was on. */
export function fitHighlight({
  example,
  text,
  underline,
}: {
  example: string | null;
  text: string;
  underline: string | null;
}) {
  return {
    example: example !== null && isExampleQuote({ quote: example, text }) ? example : null,
    underline:
      underline !== null && isUnderlineQuote({ quote: underline, text }) ? underline : null,
  };
}
