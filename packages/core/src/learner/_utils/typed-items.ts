import { matchTypedAnswer } from "@zoonk/ai/tasks/grading/typed-answer-match";
import { type LessonVisual } from "@zoonk/ai/tasks/visuals/visual-schema";
import { type Item } from "@zoonk/db";
import { readStoredItem } from "../../library/items/_utils/read-stored-item";
import { type ParsedItemContent } from "../../library/items/item-content";
import { type ItemImage, toItemImage } from "../../library/items/item-image";
import { toLearnerVisual } from "../../library/quality/learner-visual";
import { type RecordedMistakeSnapshot as MistakeSnapshot } from "../../mistakes/mistake-snapshot";
import { type BankItem } from "./choice-items";

type TypedContent = Extract<ParsedItemContent, { format: "typed" }>;

export type TypedItem = Pick<Item, "id" | "language" | "skillId"> &
  TypedContent & { image: ItemImage | null };

/** Omits key points and accepted answers. */
export type TypedQuestionView = {
  context: string | null;
  format: "typed";
  image: ItemImage | null;
  itemId: string;
  options: null;
  question: string;
  skillId: string;
  visual: LessonVisual | null;
};

/** Returns null for unsupported or invalid content. */
export function parseTypedItem(item: BankItem): TypedItem | null {
  if (item.format !== "typed") {
    return null;
  }

  const parsed = readStoredItem({ format: item.format, item });

  return parsed?.format === "typed"
    ? {
        ...parsed,
        id: item.id,
        image: toItemImage({ content: parsed.content, mediaAsset: item.mediaAsset }),
        language: item.language,
        skillId: item.skillId,
      }
    : null;
}

export function toTypedQuestionView(item: TypedItem): TypedQuestionView {
  return {
    context: item.content.context,
    format: item.format,
    image: item.image,
    itemId: item.id,
    options: null,
    question: item.content.question,
    skillId: item.skillId,
    visual: toLearnerVisual(item.content.visual),
  };
}

export function getTypedQuestionText(item: TypedItem): string {
  const { context, question } = item.content;
  return context ? `${context}\n\n${question}` : question;
}

export function getTypedCorrectAnswer(item: TypedItem): string {
  return item.content.acceptedAnswers[0] ?? item.content.sampleAnswer;
}

/** One groups thousands with a comma and the other with a point. */
const NUMBER_CONVENTIONS = ["en", "pt"];

/**
 * The first check, before anyone knows the language the block practices: "1,000" matches only what
 * reads the same whether it's a thousand or a one. A miss goes on to `gradeTypedItemAnswer`.
 */
export function matchesAcceptedAnswer({ item, text }: { item: TypedItem; text: string }): boolean {
  return NUMBER_CONVENTIONS.every((language) => {
    const { kind } = matchTypedAnswer({
      acceptedAnswers: item.content.acceptedAnswers,
      answer: text,
      language,
    });

    return kind === "exact" || kind === "typo";
  });
}

/**
 * The last word when no model can grade it, so a plain misspelling passes. Rounded numbers don't: a
 * shared item may test the exact number heard in listening.
 */
export function isAcceptedWithoutModel({
  item,
  practicedLanguage,
  text,
}: {
  item: TypedItem;
  practicedLanguage: string | null;
  text: string;
}): boolean {
  const { kind } = matchTypedAnswer({
    acceptedAnswers: item.content.acceptedAnswers,
    answer: text,
    language: practicedLanguage ?? item.language,
  });

  return kind === "exact" || kind === "typo" || kind === "slip";
}

export function toTypedSnapshot({
  explanation,
  item,
  text,
}: {
  explanation: string | null;
  item: TypedItem;
  text: string | null;
}): MistakeSnapshot {
  return {
    answer: text,
    correctAnswer: getTypedCorrectAnswer(item),
    explanation,
    format: item.format,
    misconception: null,
    question: item.content.question,
    replay: { item, kind: "item" },
  };
}
