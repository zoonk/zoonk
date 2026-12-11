import { MAX_GOAL_PROMPT_LENGTH } from "@zoonk/core/goals/goal-input-limits";
import { isJsonObject } from "@zoonk/utils/json";
import { tabStorage } from "../../_utils/device-storage";
import { type GoalPaste } from "./goal-box";
import { type StartAttachment } from "./material-goal";
import { toHeldLink, toHeldText } from "./material-items";
import { toPastedMaterial } from "./pasted-material";

const CARRIED_KEY = "zoonk:start-material";

type CarriedItem = { kind: "link"; url: string } | { kind: "text"; text: string };

/** What a box couldn't send where it was: the words and the material held on this device. */
type CarriedMaterial = { items: CarriedItem[]; words: string };

function toCarriedItem(item: StartAttachment): CarriedItem | null {
  if (item.url) {
    return { kind: "link", url: item.url };
  }

  return item.text ? { kind: "text", text: item.text } : null;
}

function isCarriedItem(value: unknown): value is CarriedItem {
  if (!isJsonObject(value)) {
    return false;
  }

  return (
    (value.kind === "link" && typeof value.url === "string") ||
    (value.kind === "text" && typeof value.text === "string")
  );
}

function toHeldItem(item: CarriedItem): StartAttachment {
  return item.kind === "link" ? toHeldLink(item.url) : toHeldText(item.text);
}

/** Kept in this tab, for Start to open with after a sign-up or from another page's box. */
export function carryMaterial({
  items,
  words,
}: {
  items: readonly StartAttachment[];
  words: string;
}): void {
  const carried = items.map((item) => toCarriedItem(item)).filter((item) => item !== null);
  tabStorage.set(CARRIED_KEY, JSON.stringify({ items: carried, words } satisfies CarriedMaterial));
}

/** Taken once: Start opens with it the next time only. */
export function takeCarriedMaterial(): { items: StartAttachment[]; words: string } | null {
  const carried = tabStorage.getJson(CARRIED_KEY);
  tabStorage.remove(CARRIED_KEY);

  if (
    !isJsonObject(carried) ||
    !Array.isArray(carried.items) ||
    typeof carried.words !== "string"
  ) {
    return null;
  }

  return {
    items: carried.items.filter((item) => isCarriedItem(item)).map((item) => toHeldItem(item)),
    words: carried.words,
  };
}

/**
 * A box with no room for material (the Plan's, the buddy's) carries a long paste or a lone link to
 * Start with its words instead of cutting it. True when it was carried, so the host opens Start.
 */
export function carryPastedMaterial(paste: GoalPaste): boolean {
  const pasted = toPastedMaterial({
    pasted: paste.text,
    selectionLength: paste.selectionLength,
    wordsLength: paste.words.length,
  });

  if (pasted.kind === "inline") {
    return false;
  }

  const item = pasted.kind === "link" ? toHeldLink(pasted.url) : toHeldText(pasted.text);
  carryMaterial({ items: [item], words: paste.words });
  return true;
}

/**
 * What a box held before its code arrived, kept as the paste it was until the words are sent: the
 * paste goes on as one would, and words typed beside it stay words. Once it was edited it's plain
 * words, unless they're still past the goal's limit, which only that paste could have taken them.
 */
export function toEarlyPaste({
  early,
  words,
}: {
  early: string | null;
  words: string;
}): GoalPaste | null {
  if (!early) {
    return null;
  }

  if (words.includes(early)) {
    return { files: [], selectionLength: 0, text: early, words: words.replace(early, "").trim() };
  }

  return words.trim().length > MAX_GOAL_PROMPT_LENGTH
    ? { files: [], selectionLength: 0, text: words, words: "" }
    : null;
}

/** The paste handler of a box that carries material to Start; `onCarried` opens Start. */
export function getCarryingPaste(onCarried: () => void) {
  return (paste: GoalPaste): boolean => {
    const carried = carryPastedMaterial(paste);

    if (carried) {
      onCarried();
    }

    return carried;
  };
}
