import { type Decision } from "@zoonk/core/teams/results/decision-contract";
import { type QueueEntry } from "@zoonk/core/teams/today/order-queue";
import { type OnHome } from "./on-home";
import { type QueueItem } from "./queue-item";
import { useCourseItems } from "./use-course-items";
import { useGivenItem, useMonthStopItem } from "./use-given-items";
import { useOwnItems, usePracticeItems } from "./use-other-items";
import {
  useJoinItem,
  useLanguageItem,
  useNewPersonItem,
  usePlanItem,
  useShownItem,
} from "./use-people-items";
import { useRequiredItems } from "./use-required-items";
import { useAnswerItem, useNoteItem, useQuestionItem } from "./use-word-items";

type DecisionItems = {
  [Kind in Decision["kind"]]: (decision: Extract<Decision, { kind: Kind }>) => QueueItem;
};

/** What waits for somebody by what they are at the company. */
function useDecisionItem(onHome: OnHome): (decision: Decision) => QueueItem {
  const items: DecisionItems = {
    ...useCourseItems(onHome),
    ...useRequiredItems(onHome),
    join: useJoinItem(onHome),
    note: useNoteItem(onHome),
    otherLanguage: useLanguageItem(onHome),
    plan: usePlanItem(onHome),
    shown: useShownItem(onHome),
  };

  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Each kind has the function of its own kind.
  return (decision) => (items[decision.kind] as (one: Decision) => QueueItem)(decision);
}

/** How each thing that waits looks and reads, and what its press does. */
export function useQueueItem(onHome: OnHome): (entry: QueueEntry) => QueueItem {
  const toDecision = useDecisionItem(onHome);
  const toAnswer = useAnswerItem(onHome);
  const toGiven = useGivenItem(onHome);
  const toNewPerson = useNewPersonItem(onHome);
  const toQuestion = useQuestionItem(onHome);
  const toStop = useMonthStopItem(onHome);
  const own = useOwnItems(onHome);
  const practices = usePracticeItems(onHome);

  return (entry) => {
    switch (entry.kind) {
      case "decision":
        return toDecision(entry.decision);
      case "question":
        return toQuestion(entry.question);
      case "newPerson":
        return toNewPerson(entry.row);
      case "monthStop":
        return toStop(entry);
      case "given":
        return toGiven(entry.item);
      case "answer":
        return toAnswer(entry.answer);
      case "toShow":
        return practices.toShow(entry.ask);
      case "someoneNew":
        return practices.someoneNew(entry.practice);
      case "returns":
        return own.returns(entry.count);
      case "lastDay":
        return own.lastDay(entry.day);
      case "nowOwns":
        return own.nowOwns(entry.wasLeavingOn);
      default:
        return entry satisfies never;
    }
  };
}
