import "server-only";
import { isDeepStrictEqual } from "node:util";
import { GENERATED_ITEM_SCHEMAS, type GeneratedItem } from "@zoonk/ai/tasks/items/item-schemas";
import { lessonVisualSchema } from "@zoonk/ai/tasks/visuals/visual-schema";
import {
  type ContentStage,
  type Item,
  type TransactionClient,
  eq,
  foundRow,
  sameAs,
  tables,
} from "@zoonk/db";
import { z } from "zod";
import { asStoredJson } from "../../../_utils/stored-json";
import { type ContentOwner, getContentOwner } from "../../_utils/content-organization";
import { type LibraryProvenance, toProvenanceData } from "../../_utils/library-rows";
import {
  type HeardPicture,
  choiceExtras,
  normalizeItem,
  parseItemContent,
  toStoredItem,
} from "../../items/item-content";
import { isSecondTakeIdentityKey } from "../../second-takes/second-take-identity";
import { type ScreenMathItem } from "../../steps/written-screens";
import { CURRENT_STEPS } from "../lesson-versions";

/** A screen's question carries the visual as core drew it, with its source, not as the writer wrote it. */
export const screenQuestionSchema = z.discriminatedUnion("format", [
  GENERATED_ITEM_SCHEMAS.numeric,
  GENERATED_ITEM_SCHEMAS.multipleChoice.extend({
    ...choiceExtras,
    visual: lessonVisualSchema.nullable(),
  }),
]);

type ScreenQuestion = z.infer<typeof screenQuestionSchema>;
export type CheckQuestion = Extract<ScreenQuestion, { format: "multipleChoice" }>;

type QuestionScreen = {
  provenance: LibraryProvenance;
  question: ScreenQuestion | null;
  skillId: string | null;
};

type AskedItem = Pick<Item, "content" | "format" | "id" | "skillId">;

export function toScreenQuestion(
  mathItem: ScreenMathItem | null,
): Extract<GeneratedItem, { format: "numeric" }> | null {
  return mathItem && { ...mathItem, difficulty: "medium", format: "numeric", otherSolutions: [] };
}

export function parseScreenQuestion(stored: unknown): ScreenQuestion | null {
  return screenQuestionSchema.nullable().parse(stored);
}

type ChoiceItem = Extract<
  ReturnType<typeof parseItemContent>,
  { format: "multipleChoice" }
>["content"];

type ChoiceOption = ChoiceItem["options"][number];

function sameOptionKey(a: ChoiceOption, b: ChoiceOption): boolean {
  return a.text === b.text && a.isCorrect === b.isCorrect;
}

/** What was asked for. Whether it's drawn yet makes no other question. */
function toAsked(heard: ChoiceItem["heard"]): { picture: HeardPicture | null } | undefined {
  return heard && { ...heard, picture: heard.picture && { ...heard.picture, assetId: null } };
}

function orderToMatch(options: ChoiceOption[], previous: ChoiceOption[]): ChoiceOption[] {
  const left = [...options];

  return previous.flatMap((option) => {
    const index = left.findIndex((candidate) => sameOptionKey(candidate, option));
    return index === -1 ? [] : left.splice(index, 1);
  });
}

function matchChoice(previous: unknown, next: unknown): ChoiceItem | null {
  const before = parseItemContent({ content: previous, format: "multipleChoice" });
  const after = parseItemContent({ content: next, format: "multipleChoice" });

  if (before.format !== "multipleChoice" || after.format !== "multipleChoice") {
    return null;
  }

  const { heard: previousHeard, options: previousOptions, ...stimulus } = before.content;
  const { heard, options, ...nextStimulus } = after.content;

  if (
    !isDeepStrictEqual(toAsked(previousHeard), toAsked(heard)) ||
    !isDeepStrictEqual(stimulus, nextStimulus) ||
    previousOptions.length !== options.length
  ) {
    return null;
  }

  const ordered = orderToMatch(options, previousOptions);
  return ordered.length === options.length ? { ...after.content, options: ordered } : null;
}

type QuestionMatch = { item: AskedItem; updatedChoice: ChoiceItem | null };

function matchQuestionContent(
  item: AskedItem,
  normalized: ReturnType<typeof normalizeItem>,
): QuestionMatch | null {
  if (item.format !== normalized.format) {
    return null;
  }

  if (normalized.format === "multipleChoice") {
    const updatedChoice = matchChoice(item.content, normalized.content);
    return updatedChoice ? { item, updatedChoice } : null;
  }

  const content = asStoredJson(normalized.content);
  return isDeepStrictEqual(item.content, content) ? { item, updatedChoice: null } : null;
}

export function findQuestionMatch({
  items,
  question,
  skillId,
}: {
  items: Iterable<AskedItem>;
  question: ScreenQuestion;
  skillId: string;
}): QuestionMatch | null {
  const normalized = normalizeItem(question);

  for (const item of items) {
    const match = item.skillId === skillId ? matchQuestionContent(item, normalized) : null;

    if (match) {
      return match;
    }
  }

  return null;
}

export async function reuseQuestionItem(
  tx: TransactionClient,
  { item, updatedChoice }: QuestionMatch,
): Promise<string> {
  if (updatedChoice && !isDeepStrictEqual(item.content, updatedChoice)) {
    foundRow(
      await tx
        .update(tables.items)
        .set({ content: updatedChoice })
        .where(eq(tables.items.id, item.id))
        .returning({ id: tables.items.id }),
    );

    await tx.delete(tables.answerExplanations).where(eq(tables.answerExplanations.itemId, item.id));
  }

  return item.id;
}

export function questionItemData({
  contentOwner,
  language,
  question,
  skillId,
  stage,
}: {
  contentOwner: ContentOwner;
  language: string;
  question: ScreenQuestion;
  skillId: string;
  /** Its lesson's. */
  stage: ContentStage | null;
}) {
  return { ...toStoredItem(question), ...contentOwner, language, skillId, stage };
}

export async function saveQuestionItem(
  tx: TransactionClient,
  {
    available,
    contentOwner,
    language,
    screen,
    stage,
  }: {
    available: Map<string, AskedItem>;
    contentOwner: ContentOwner;
    language: string;
    screen: QuestionScreen;
    stage: ContentStage | null;
  },
): Promise<string | null> {
  const { provenance, question, skillId } = screen;

  if (!question || !skillId) {
    return null;
  }

  const match = findQuestionMatch({ items: available.values(), question, skillId });

  if (match) {
    available.delete(match.item.id);
    return reuseQuestionItem(tx, match);
  }

  const item = foundRow(
    await tx
      .insert(tables.items)
      .values({
        ...questionItemData({ contentOwner, language, question, skillId, stage }),
        ...toProvenanceData(provenance),
      })
      .returning(),
  );

  return item.id;
}

/** Run before retiring the current version so its questions can keep their IDs. */
export async function saveQuestionItems(
  tx: TransactionClient,
  {
    language,
    lessonId,
    screens,
  }: { language: string; lessonId: string; screens: readonly QuestionScreen[] },
): Promise<(string | null)[]> {
  const skillIds = screens.flatMap(({ question, skillId }) =>
    question && skillId ? [skillId] : [],
  );

  if (skillIds.length === 0) {
    return screens.map(() => null);
  }

  const [asked, { contentOwner, skills: matchingSkills, stage }] = await Promise.all([
    tx.query.items.findMany({
      columns: { content: true, format: true, id: true, skillId: true },
      where: { steps: { lessonId, ...CURRENT_STEPS } },
    }),
    findMatchingSkills(tx, { lessonId, skillIds }),
  ]);

  const available = new Map(asked.map((item) => [item.id, item]));
  const allowed = new Set(matchingSkills.map(({ id }) => id));

  return Promise.all(
    screens.map((screen) =>
      screen.skillId && allowed.has(screen.skillId)
        ? saveQuestionItem(tx, { available, contentOwner, language, screen, stage })
        : Promise.resolve(null),
    ),
  );
}

async function findMatchingSkills(
  tx: TransactionClient,
  { lessonId, skillIds }: { lessonId: string; skillIds: string[] },
) {
  const lesson = foundRow(
    await tx.query.lessons.findFirst({
      columns: {
        identityKey: true,
        organizationId: true,
        ownerId: true,
        stage: true,
        visibility: true,
      },
      where: { id: lessonId },
    }),
  );

  const contentOwner = getContentOwner(lesson);

  if (isSecondTakeIdentityKey(lesson.identityKey)) {
    return { contentOwner, skills: [], stage: lesson.stage };
  }

  const skills = await tx.query.skills.findMany({
    columns: { id: true },
    where: {
      OR: [
        { organizationId: { isNull: true } },
        { organizationId: sameAs(contentOwner.organizationId) },
      ],
      id: { in: [...skillIds] },
      ownerId: sameAs(lesson.ownerId),
    },
  });

  return { contentOwner, skills, stage: lesson.stage };
}
