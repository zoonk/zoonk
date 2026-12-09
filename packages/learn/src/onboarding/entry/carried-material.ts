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
export function carryPastedMaterial({
  paste,
  words,
}: {
  paste: GoalPaste;
  words: string;
}): boolean {
  const pasted = toPastedMaterial({
    pasted: paste.text,
    selectionLength: paste.selectionLength,
    wordsLength: paste.wordsLength,
  });

  if (pasted.kind === "inline") {
    return false;
  }

  const item = pasted.kind === "link" ? toHeldLink(pasted.url) : toHeldText(pasted.text);
  carryMaterial({ items: [item], words });
  return true;
}

/** The paste handler of a box that carries material to Start; `onCarried` opens Start. */
export function getCarryingPaste({
  field,
  onCarried,
}: {
  field: React.RefObject<HTMLTextAreaElement | null>;
  onCarried: () => void;
}) {
  return (paste: GoalPaste): boolean => {
    const carried = carryPastedMaterial({ paste, words: field.current?.value ?? "" });

    if (carried) {
      onCarried();
    }

    return carried;
  };
}
