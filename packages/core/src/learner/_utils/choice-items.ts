import { type Item, type ItemFormat, type MediaAsset } from "@zoonk/db";
import { reportFailure } from "@zoonk/utils/logger";
import { type ParsedItemContent, parseItemContent } from "../../library/items/item-content";
import { type ItemImage, toItemImage } from "../../library/items/item-image";
import { type ItemSetView } from "../../library/items/item-set-view";
import { toItemSetView } from "../../library/items/item-sets";
import { gradeOptionPicks } from "../../library/items/option-picks";
import { toLearnerVisual } from "../../library/quality/learner-visual";
import {
  type RecordedMistakeSnapshot as MistakeSnapshot,
  withMistakeStimulus,
} from "../../mistakes/mistake-snapshot";
import { showInOrder } from "../../sessions/_utils/shown-order";
import { type ChoiceAnswer } from "../contract";

export const GRADABLE_ITEM_FORMATS = [
  "multipleChoice",
  "trueFalse",
] as const satisfies ItemFormat[];

type ChoiceContent = Extract<ParsedItemContent, { format: (typeof GRADABLE_ITEM_FORMATS)[number] }>;

export type ChoiceItem = Pick<Item, "id" | "language" | "skillId"> &
  ChoiceContent & { image: ItemImage | null; set?: ItemSetView | null };

export type BankItem = Pick<Item, "content" | "format" | "id" | "language" | "skillId"> & {
  mediaAsset?: Pick<MediaAsset, "height" | "url" | "width"> | null;
  set?: Parameters<typeof toItemSetView>[0]["item"]["set"];
  setPosition?: number | null;
};

function isGradableFormat(format: ItemFormat): format is ChoiceContent["format"] {
  return GRADABLE_ITEM_FORMATS.some((gradable) => gradable === format);
}

/** Returns null for unsupported or invalid stored content; parse failures are logged. */
export function parseChoiceItem(item: BankItem): ChoiceItem | null {
  if (!isGradableFormat(item.format)) {
    return null;
  }

  try {
    const parsed = parseItemContent({ content: item.content, format: item.format });

    return parsed.format === "multipleChoice" || parsed.format === "trueFalse"
      ? {
          ...parsed,
          id: item.id,
          image: toItemImage({ content: parsed.content, mediaAsset: item.mediaAsset }),
          language: item.language,
          set: item.set
            ? toItemSetView({ item: { set: item.set, setPosition: item.setPosition ?? null } })
            : null,
          skillId: item.skillId,
        }
      : null;
  } catch (error) {
    reportFailure("Item content doesn't match its format", {
      error,
      key: item.format,
      tags: { "item.id": item.id },
    });

    return null;
  }
}

/**
 * The item as one showing lays it out: options in their own order for each block or sitting, so a
 * question that comes back tests what the options say rather than where they were. Show, grade and
 * read back an answer from the same showing's item.
 */
export function showChoiceItem({ item, seed }: { item: ChoiceItem; seed: string }): ChoiceItem {
  if (item.format !== "multipleChoice" || item.content.quoted || item.content.fixedOrder) {
    return item;
  }

  return {
    ...item,
    content: { ...item.content, options: showInOrder({ items: item.content.options, seed }) },
  };
}

/** Omits correct answers and explanations. */
export function toQuestionView(item: ChoiceItem) {
  const base = {
    context: item.content.context,
    image: item.image,
    itemId: item.id,
    skillId: item.skillId,
    visual: toLearnerVisual(item.content.visual),
  };

  if (item.format === "trueFalse") {
    return { ...base, format: item.format, options: null, question: item.content.statement };
  }

  return {
    ...base,
    format: item.format,
    options: item.content.options.map((option) => option.text),
    question: item.content.question,
    /** How many options the learner picks: one, an exact number, or every right one ("all"). */
    select: item.content.select,
  };
}

export function isSinglePick(item: ChoiceItem): boolean {
  return item.format === "trueFalse" || item.content.select === 1;
}

function getRightIndexes(options: readonly { isCorrect: boolean }[]): number[] {
  return options.flatMap((option, index) => (option.isCorrect ? [index] : []));
}

export function getChoiceCorrectAnswer(
  item: ChoiceItem,
): { isTrue: boolean } | { selectedIndex: number } | { selectedIndexes: number[] } {
  if (item.format === "trueFalse") {
    return { isTrue: item.content.isTrue };
  }

  const right = getRightIndexes(item.content.options);
  return isSinglePick(item) ? { selectedIndex: right[0] ?? -1 } : { selectedIndexes: right };
}

export function hasMisconceptions(item: ChoiceItem): boolean {
  if (item.format === "trueFalse") {
    return Boolean(item.content.misconception);
  }

  return item.content.options.some((option) => !option.isCorrect && Boolean(option.misconception));
}

type GradedChoice = { dontKnow: boolean; isCorrect: boolean; snapshot: MistakeSnapshot };

function gradeTrueFalse({
  answer,
  item,
}: {
  answer: ChoiceAnswer;
  item: Extract<ChoiceItem, { format: "trueFalse" }>;
}): GradedChoice {
  const picked = "isTrue" in answer ? answer.isTrue : null;
  const isCorrect = picked === item.content.isTrue;

  return {
    dontKnow: "dontKnow" in answer,
    isCorrect,
    snapshot: {
      answer: picked === null ? null : String(picked),
      correctAnswer: String(item.content.isTrue),
      explanation: item.content.reason,
      format: item.format,
      misconception: isCorrect || picked === null ? null : item.content.misconception,
      question: item.content.statement,
    },
  };
}

function getPicks(answer: ChoiceAnswer): number[] {
  if ("selectedIndex" in answer) {
    return [answer.selectedIndex];
  }

  return "selectedIndexes" in answer ? [...new Set(answer.selectedIndexes)] : [];
}

function joinTexts(options: readonly { text: string }[]): string | null {
  return options.length > 0 ? options.map((option) => option.text).join("; ") : null;
}

function explainPicks({
  isCorrect,
  missed,
  picked,
}: {
  isCorrect: boolean;
  missed: readonly { isCorrect: boolean; reason: string }[];
  picked: readonly { isCorrect: boolean; reason: string }[];
}): string | null {
  const explained = isCorrect
    ? picked
    : [...picked.filter((option) => !option.isCorrect), ...missed];

  const reasons = explained.map((option) => option.reason);
  return reasons.length > 0 ? reasons.join(" ") : null;
}

function gradeMultipleChoice({
  answer,
  item,
}: {
  answer: ChoiceAnswer;
  item: Extract<ChoiceItem, { format: "multipleChoice" }>;
}): GradedChoice {
  const { options } = item.content;
  const picks = getPicks(answer);
  const graded = gradeOptionPicks({ options, picked: picks });
  const picked = picks.flatMap((index) => options[index] ?? []);
  const missed = options.filter((option, index) => option.isCorrect && !picks.includes(index));
  const trap = picked.find((option) => !option.isCorrect);

  return {
    dontKnow: "dontKnow" in answer,
    isCorrect: picks.length > 0 && graded.isCorrect,
    snapshot: {
      answer: joinTexts(picked),
      correctAnswer: joinTexts(options.filter((option) => option.isCorrect)),
      explanation: explainPicks({ isCorrect: graded.isCorrect, missed, picked }),
      format: item.format,
      misconception: trap?.misconception ?? null,
      question: item.content.question,
    },
  };
}

/**
 * Invalid answer shapes, pick counts, and out-of-range options count as wrong. Grades against
 * `shown`, the layout the learner answered, while a mistake's replay keeps the stored item, which
 * its next showing lays out again.
 */
export function gradeChoiceAnswer({
  answer,
  item,
  shown = item,
}: {
  answer: ChoiceAnswer;
  item: ChoiceItem;
  shown?: ChoiceItem;
}) {
  const graded =
    shown.format === "trueFalse"
      ? gradeTrueFalse({ answer, item: shown })
      : gradeMultipleChoice({ answer, item: shown });

  return {
    ...graded,
    snapshot: withMistakeStimulus({
      snapshot: { ...graded.snapshot, replay: { item, kind: "item" } },
      stimulus: {
        context: item.content.context,
        image: item.image,
        set: item.set,
        visual: item.content.visual,
      },
    }),
  };
}
