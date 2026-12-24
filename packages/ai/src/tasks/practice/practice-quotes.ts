import { removeAccents } from "@zoonk/utils/string";
import { type PracticeSaid } from "./practice-transcript";

/** Double marks of the ten languages we write in. A single mark is also an apostrophe. */
const QUOTED = /["“”„«「『](?<words>[^"“”„«»「」『』]+)["“”»」』]/gu;
const NOT_A_WORD = /[^\p{L}\p{N}]+/gu;

function fold(text: string): string {
  return removeAccents(text).toLowerCase().replaceAll(NOT_A_WORD, " ").trim();
}

/** Whether a text puts in quotation marks something neither side said. */
export function hasUnsaidQuote({
  said,
  text,
}: {
  said: readonly PracticeSaid[];
  text: string;
}): boolean {
  const lines = said.map(({ words }) => fold(words));

  return [...text.matchAll(QUOTED)].some(
    ({ groups }) => !lines.some((line) => line.includes(fold(groups?.words ?? ""))),
  );
}
