import { randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { findQuestionMatch } from "../../../library/lessons/_utils/screen-question-item";
import { toCheckQuestion } from "../../../library/steps/_utils/check-question";
import { type Screen, type ScreenList, type StoredScreens } from "./schema";
import { type ScreenLesson } from "./snapshot";

type Entry = ScreenList["screens"][number];

/** The sentence it quotes only follows its screen, so it changes nothing about the question. */
export function asksTheSame(after: Screen["content"], before?: Screen["content"]): boolean {
  return isDeepStrictEqual({ ...after, basis: null }, { ...before, basis: null });
}

export function updateCheckLink({
  allocatedItemId,
  item,
  newItems,
  screen,
}: {
  allocatedItemId?: string | null;
  item: ReturnType<ScreenLesson["items"]["get"]>;
  newItems: StoredScreens["newItems"];
  screen: Screen;
}) {
  if (screen.kind !== "check" || item?.format !== "multipleChoice") {
    return;
  }

  const question =
    !screen.mediaAssetId && screen.optionPictures.length === 0
      ? toCheckQuestion(screen.content)
      : null;

  if (!question || !screen.skillId) {
    screen.itemId = null;
    return;
  }

  if (findQuestionMatch({ items: [item], question, skillId: screen.skillId })) {
    return;
  }

  if (item.retiredAt) {
    screen.itemId = null;
    return;
  }

  const id = allocatedItemId ?? randomUUID();
  screen.itemId = id;
  newItems.push({ id, question, skillId: screen.skillId });
}

/**
 * A numeric question computes its options, so one a company writes over is its own question from
 * here on: practice asks it as the lesson does.
 */
export function letGoOfNumeric({
  entry,
  item,
  original,
  screen,
}: {
  entry: Entry;
  item: ReturnType<ScreenLesson["items"]["get"]>;
  original?: Screen;
  screen: Screen;
}): boolean {
  const letsGo =
    item?.format === "numeric" &&
    entry.content !== undefined &&
    !asksTheSame(entry.content, original?.content);

  if (letsGo) {
    screen.itemId = null;
  }

  return letsGo;
}

/**
 * A check that can be asked on its own joins the questions practice and review pick from: a new one,
 * unless its company says it needs the lesson, and one that couldn't be asked until now, such as for
 * its picture.
 */
export function askInPractice({
  allocatedItemId,
  newItems,
  screen,
}: {
  allocatedItemId?: string | null;
  newItems: StoredScreens["newItems"];
  screen: Screen;
}) {
  const question =
    screen.kind === "check" && !screen.itemId ? toCheckQuestion(screen.content) : null;

  if (question && screen.skillId) {
    screen.itemId = allocatedItemId ?? randomUUID();
    newItems.push({ id: screen.itemId, question, skillId: screen.skillId });
  }
}

/** Whether practice may ask a screen's question from now on, when it couldn't before. */
export function joinsPractice({
  byCompany,
  entry,
  original,
  rewritesNumeric,
}: {
  byCompany: boolean;
  entry: Entry;
  original?: Screen;
  rewritesNumeric: boolean;
}): boolean {
  if ("kind" in entry) {
    return entry.standsAlone ?? byCompany;
  }

  return rewritesNumeric || (byCompany && !toCheckQuestion(original?.content));
}
