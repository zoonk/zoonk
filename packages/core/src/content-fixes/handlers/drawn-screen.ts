import { isDeepStrictEqual } from "node:util";
import { type StepKind } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { drawnExplanationSchema } from "../../library/drawings/drawn-contract";
import { wordsOfDrawn } from "../../library/drawings/words-of-drawn";
import { type Json } from "../_utils/resolved-change";

const WORDS = new Set(["after", "ask", "does", "label", "line", "name", "press", "text", "word"]);

/** What a drawn screen says. The rest of it is where its drawing stands and which places are right. */
export function isDrawnWord(path: readonly (number | string)[]): boolean {
  return path[0] === "drawn" && WORDS.has(String(path.at(-1)));
}

/** A drawn explanation's `text` is always what its drawn screen says, so a fix edits those words, never the text alone. */
export function resolveDrawnScreen({
  before,
  content,
  kind,
}: {
  before?: Json;
  content: Record<string, Json>;
  kind: StepKind;
}): { content: Record<string, Json> } | { problem: string } {
  const drawn = kind === "explanation" ? drawnExplanationSchema.safeParse(content.drawn) : null;

  if (!drawn?.success) {
    return { content };
  }

  const text = wordsOfDrawn(drawn.data);

  if (
    isJsonObject(before) &&
    isDeepStrictEqual(before.drawn, content.drawn) &&
    content.text !== undefined &&
    content.text !== before.text &&
    content.text !== text
  ) {
    return { problem: "Edit the words in `drawn` to change this screen's text." };
  }

  return { content: { ...content, text } };
}
