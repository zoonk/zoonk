import { type Item } from "@zoonk/db";
import { readStoredItem } from "../../library/items/_utils/read-stored-item";
import { type parseItemContent } from "../../library/items/item-content";
import { type QuestionAnswer } from "../contract";
import { getShownOrder } from "./shown-order";

type OrderContent = Extract<ReturnType<typeof parseItemContent>, { format: "order" }>["content"];

export type OrderItem = Pick<Item, "id" | "language" | "skillId"> & {
  content: OrderContent;
  format: "order";
};

type BankItem = Pick<Item, "content" | "format" | "id" | "language" | "skillId">;

export function parseOrderItem(item: BankItem): OrderItem | null {
  if (item.format !== "order") {
    return null;
  }

  const parsed = readStoredItem({ format: item.format, item });

  return parsed?.format === "order"
    ? { ...parsed, id: item.id, language: item.language, skillId: item.skillId }
    : null;
}

type ShownOrderItem = { blockId: string; item: OrderItem };

function getStepOrder({ blockId, item }: ShownOrderItem): number[] {
  return getShownOrder({ count: item.content.steps.length, seed: `${blockId}:${item.id}` });
}

export function toOrderQuestion(shown: ShownOrderItem) {
  return toArrangedOrderQuestion({ item: shown.item, order: getStepOrder(shown) });
}

/** `order` is the steps as they're shown, each place naming the stored step it holds. */
type ArrangedSteps = { item: OrderItem; order: readonly number[] };

export function toArrangedOrderQuestion({ item, order }: ArrangedSteps) {
  return {
    context: null,
    format: item.format,
    image: null,
    itemId: item.id,
    options: order.map((index) => item.content.steps[index] ?? ""),
    question: item.content.question,
    skillId: item.skillId,
    visual: null,
  };
}

function describeSteps({ item, steps }: { item: OrderItem; steps: readonly number[] }): string {
  return steps.map((index) => item.content.steps[index] ?? "?").join(" → ");
}

/** Input order indexes refer to displayed steps; mismatched answer shapes count as wrong. */
export function gradeOrder({ answer, ...shown }: ShownOrderItem & { answer: QuestionAnswer }) {
  return gradeArrangedOrder({ answer, item: shown.item, order: getStepOrder(shown) });
}

export function gradeArrangedOrder({
  answer,
  item,
  order: shown,
}: ArrangedSteps & { answer: QuestionAnswer }) {
  const steps = "order" in answer ? answer.order.map((index) => shown[index] ?? -1) : [];

  const isCorrect =
    steps.length === item.content.steps.length && steps.every((step, index) => step === index);

  return {
    correctAnswer: { order: item.content.steps.map((_, index) => shown.indexOf(index)) },
    explanation: item.content.reason,
    isCorrect,
    recorded: answer,
    snapshot: {
      answer: steps.length > 0 ? describeSteps({ item, steps }) : null,
      correctAnswer: describeSteps({ item, steps: item.content.steps.map((_, index) => index) }),
      explanation: item.content.reason,
      format: item.format,
      misconception: null,
      question: item.content.question,
      replay: { item, kind: "item" as const },
    },
    workedSteps: [] as string[],
  };
}
