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

/** A pasted text's chip shows its first line that has words. */
export function getPastedTitle(text: string): string {
  return (
    text
      .split("\n")
      .find((line) => line.trim())
      ?.trim() ?? ""
  );
}
