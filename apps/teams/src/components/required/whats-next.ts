import { readCardIn } from "@zoonk/core/requirements/card-in";
import { findLawCard } from "@zoonk/core/requirements/requirements";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { findObstacle } from "./find-obstacle";
import { listTasks } from "./list-tasks";
import { listWaiting } from "./list-waiting";
import { type Requirement, toFacts, usePartRows } from "./part-words";
import { type AskedReminder } from "./reminder";
import { MOST_FACES } from "./training-people";

/** A company's own copy is as long as the company makes it. */
export function isTaughtHere({ isOwnCourse, taught }: Requirement): boolean {
  return taught === "here" || isOwnCourse;
}

/** Somebody else teaches it, so what's done here is to keep who took it. */
export function isRecorded(required: Requirement): boolean {
  return !isTaughtHere(required) || required.isInPerson;
}

/** What stands over a training's people: one thing in somebody's way, then what only the company can do. */
export function useWhatsNext({ required, runs }: { required: Requirement; runs: boolean }) {
  const { cardId, rules } = required;
  const locale = useAppLocale();
  const found = cardId ? findLawCard(cardId) : null;
  const card = found && rules ? readCardIn(found, rules.place) : found;
  const rows = usePartRows(card, required);
  const obstacle = runs ? findObstacle({ card, locale, required, rows }) : null;

  const tasks = listTasks({
    card,
    recordsHere: !isRecorded(required),
    required: toFacts(required),
    rows,
    runs,
    waiting: listWaiting(required),
  });

  return { card, isClear: obstacle === null && tasks.open.length === 0, obstacle, rows, tasks };
}

export function canRemind(required: Requirement): boolean {
  const { isGiven, isReady, remind } = required;
  return isGiven && isReady && remind.people.length > 0 && !isRecorded(required);
}

export function toReminder({
  company,
  required,
}: {
  company: string;
  required: Requirement;
}): AskedReminder {
  const { id, remind, title, today } = required;
  const { length: count } = remind.people;

  return {
    company,
    count,
    dueOn: remind.dueOn ? new Date(remind.dueOn) : null,
    id,
    people: count <= MOST_FACES ? remind.people : null,
    title,
    today,
  };
}
