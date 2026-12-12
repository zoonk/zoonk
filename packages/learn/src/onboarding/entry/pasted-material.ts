import {
  MAX_GOAL_PROMPT_LENGTH,
  PASTE_AS_MATERIAL_LENGTH,
} from "@zoonk/core/goals/goal-input-limits";

export type PastedMaterial =
  | { kind: "inline" }
  | { kind: "link"; url: string }
  | { kind: "text"; text: string };

const WEB_PROTOCOLS = new Set(["http:", "https:"]);

function toLink(pasted: string): string | null {
  const url = pasted.trim();

  if (/\s/u.test(url) || !URL.canParse(url)) {
    return null;
  }

  return WEB_PROTOCOLS.has(new URL(url).protocol) ? url : null;
}

/**
 * A lone link becomes a link to read, and a long paste becomes text to read, so nothing is cut at the
 * goal's limit. `wordsLength` and `selectionLength` are what the box holds and what the paste replaces.
 */
export function toPastedMaterial({
  pasted,
  selectionLength,
  wordsLength,
}: {
  pasted: string;
  selectionLength: number;
  wordsLength: number;
}): PastedMaterial {
  const url = toLink(pasted);

  if (url) {
    return { kind: "link", url };
  }

  const text = pasted.trim();
  const after = wordsLength - selectionLength + pasted.length;

  if (text && (text.length >= PASTE_AS_MATERIAL_LENGTH || after > MAX_GOAL_PROMPT_LENGTH)) {
    return { kind: "text", text };
  }

  return { kind: "inline" };
}

/**
 * At the upload limit a lone link can't be read, so it stays in the words, where the limit already
 * shows; one the words can't take whole is kept as text instead, never cut.
 */
export function withLinksCapped({
  pasted,
  selectionLength,
  wordsLength,
}: {
  pasted: PastedMaterial;
  selectionLength: number;
  wordsLength: number;
}): PastedMaterial {
  if (pasted.kind !== "link") {
    return pasted;
  }

  const fits = wordsLength - selectionLength + pasted.url.length <= MAX_GOAL_PROMPT_LENGTH;
  return fits ? { kind: "inline" } : { kind: "text", text: pasted.url };
}

/**
 * The words a paste landed in, without it: a text box keeps its lines with `\n` only. Null when the
 * paste isn't in them whole anymore.
 */
export function withoutPasted({ pasted, words }: { pasted: string; words: string }): string | null {
  const text = pasted.replaceAll(/\r\n?/gu, "\n");
  const at = words.lastIndexOf(text);
  return at === -1 ? null : `${words.slice(0, at)}${words.slice(at + text.length)}`;
}

/** What a title can hold where it's stored; a longer first line is cut at a word. */
const MAX_PASTED_TITLE_LENGTH = 120;

/** A pasted text is named by its first line that has words, as its chip shows it. */
export function getPastedTitle(text: string): string {
  const line =
    text
      .split("\n")
      .find((current) => current.trim())
      ?.trim() ?? "";

  if (line.length <= MAX_PASTED_TITLE_LENGTH) {
    return line;
  }

  const cut = line.slice(0, MAX_PASTED_TITLE_LENGTH);
  const lastSpace = cut.lastIndexOf(" ");
  return `${lastSpace > 0 ? cut.slice(0, lastSpace) : cut}…`;
}
