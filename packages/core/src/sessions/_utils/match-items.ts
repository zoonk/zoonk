import { type Item } from "@zoonk/db";
import { readStoredItem } from "../../library/items/_utils/read-stored-item";
import { type parseItemContent } from "../../library/items/item-content";
import { matchCredit } from "../../player/contracts/match-credit";
import { type MatchAnswer, type QuestionAnswer } from "../contract";
import { getShownOrder } from "./shown-order";

type MatchPairsContent = Extract<
  ReturnType<typeof parseItemContent>,
  { format: "matchPairs" }
>["content"];

export type MatchItem = Pick<Item, "id" | "language" | "skillId"> & {
  content: MatchPairsContent;
  format: "matchPairs";
};

type BankItem = Pick<Item, "content" | "format" | "id" | "language" | "skillId">;

export function parseMatchItem(item: BankItem): MatchItem | null {
  const parsed = readStoredItem({ format: "matchPairs", item });

  return parsed?.format === "matchPairs"
    ? { ...parsed, id: item.id, language: item.language, skillId: item.skillId }
    : null;
}

type ShownMatch = { blockId: string; item: MatchItem };

/** Each block shows its own order, so a returning board tests the pairs rather than their places. */
function getRightOrder({ blockId, item }: ShownMatch): number[] {
  return getShownOrder({ count: item.content.pairs.length, seed: `${blockId}:${item.id}` });
}

export function getMatchKey({ blockId, item }: ShownMatch): number[] {
  const order = getRightOrder({ blockId, item });
  return item.content.pairs.map((_, index) => order.indexOf(index));
}

/** Shuffles the right column and omits the correct pairing. */
export function toMatchQuestion({ blockId, item }: ShownMatch) {
  const pairs = item.content.pairs;

  return {
    context: null,
    format: item.format,
    image: null,
    itemId: item.id,
    left: pairs.map((pair) => pair.left),
    options: null,
    question: item.content.question,
    right: getRightOrder({ blockId, item }).map((index) => pairs[index]?.right ?? ""),
    skillId: item.skillId,
    visual: null,
  };
}

function describePairs({ item, rights }: { item: MatchItem; rights: readonly number[] }) {
  return item.content.pairs
    .map((pair, index) => `${pair.left} → ${item.content.pairs[rights[index] ?? -1]?.right ?? "?"}`)
    .join("; ");
}

function matchTries({
  item,
  misses,
  order,
}: {
  item: MatchItem;
  misses: MatchAnswer["misses"];
  order: readonly number[];
}) {
  return misses?.flatMap((miss) => {
    const picked = item.content.pairs[miss.left];
    const rightIndex = order[miss.right];
    const confusedWith = item.content.pairs[rightIndex ?? -1];
    return picked && confusedWith && miss.left !== rightIndex ? [{ confusedWith, picked }] : [];
  });
}

/** Grade indexes against the displayed column order. Only a board that checked each pair can use the correction. */
export function gradeMatch({ answer, blockId, item }: ShownMatch & { answer: QuestionAnswer }) {
  const order = getRightOrder({ blockId, item });
  const picks = "matches" in answer ? answer.matches.map((shown) => order[shown] ?? -1) : [];

  const complete =
    picks.length === item.content.pairs.length && picks.every((pick, index) => pick === index);

  const misses = "matches" in answer ? answer.misses : undefined;
  const tries = matchTries({ item, misses, order });
  const mistakes = misses?.length ?? 0;

  const credit = matchCredit({
    complete: complete && tries?.length === mistakes,
    mistakes,
    total: item.content.pairs.length,
  });

  const first = tries?.[0];

  const contrast = first
    ? `${first.picked.left} → ${first.picked.right} · ${first.confusedWith.left} → ${first.confusedWith.right}`
    : item.content.reason;

  const explanation = credit ? `${credit.count} · ${contrast}` : contrast;

  const attempted = tries
    ? tries.map(({ picked, confusedWith }) => `${picked.left} → ${confusedWith.right}`).join("; ")
    : picks.length > 0 && describePairs({ item, rights: picks });

  return {
    correctAnswer: { matches: getMatchKey({ blockId, item }) },
    correction: credit?.score,
    explanation,
    isCorrect: complete && mistakes === 0,
    recorded: answer,
    snapshot: {
      answer: attempted || null,
      correctAnswer: describePairs({ item, rights: order.map((_, index) => index) }),
      explanation,
      format: item.format,
      misconception: null,
      question: item.content.question,
      replay: { item, kind: "item" as const },
    },
    workedSteps: [] as string[],
  };
}
