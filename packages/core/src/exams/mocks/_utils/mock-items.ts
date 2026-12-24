import "server-only";
import { prisma } from "@zoonk/db";
import {
  type ChoiceItem,
  parseChoiceItem,
  showChoiceItem,
  toQuestionView,
} from "../../../learner/_utils/choice-items";
import {
  type MathItem,
  parseMathItem,
  serveMath,
  toMathQuestionView,
} from "../../../learner/_utils/math-items";
import {
  type TypedItem,
  parseTypedItem,
  toTypedQuestionView,
} from "../../../learner/_utils/typed-items";
import { withItemImage, withItemSet } from "../../../library/items/item-relations";
import { type ItemSetView } from "../../../library/items/item-set-view";
import { toItemSetView } from "../../../library/items/item-sets";
import {
  CITED_SOURCE,
  type ItemCitation,
  toItemCitation,
} from "../../../library/sources/source-citation";
import { type IrtItem, toIrtItem } from "../../scoring/irt";
import { type MockConditions } from "../mock-contract";
import { type MockQuestion } from "../mock-view-contract";

type MockQuestionItem = ChoiceItem | MathItem | TypedItem;

export type MockItem = MockQuestionItem & {
  citation: ItemCitation | null;
  irt: IrtItem;
  set: ItemSetView | null;
};

const TRUE_FALSE_OPTIONS = 2;

function getOptionCount(item: MockQuestionItem): number {
  if (item.format === "trueFalse") {
    return TRUE_FALSE_OPTIONS;
  }

  return item.format === "multipleChoice" ? item.content.options.length : 0;
}

function parseMockQuestionItem(
  row: Parameters<typeof parseChoiceItem>[0],
): MockQuestionItem | null {
  switch (row.format) {
    case "numeric":
      return parseMathItem(row);
    case "typed":
      return parseTypedItem(row);
    case "multipleChoice":
    case "trueFalse":
      return parseChoiceItem(row);
    case "essay":
    case "matchPairs":
    case "order":
    case "spoken":
      return null;
    default:
      throw new Error("Unknown item format.");
  }
}

export async function loadMockItems(
  itemIds: readonly string[],
  { reveal = false }: { reveal?: boolean } = {},
): Promise<Map<string, MockItem>> {
  const rows = await prisma.orm.public.Item.where((item) => item.id.in([...itemIds]))
    .with(withItemImage)
    .with(withItemSet)
    .include("source", (sources) => sources.select(...CITED_SOURCE))
    .all();

  return new Map(
    rows.flatMap((row) => {
      const item = parseMockQuestionItem(row);

      if (!item) {
        return [];
      }

      const mockItem: MockItem = {
        ...item,
        citation: toItemCitation(row),
        irt: toIrtItem({
          difficulty: row.difficulty,
          discrimination: row.discrimination,
          options: getOptionCount(item),
        }),
        set: toItemSetView({ item: row, reveal }),
      };

      return [[row.id, mockItem] as const];
    }),
  );
}

export function serveMockMath({ item, mockId }: { item: MathItem; mockId: string }) {
  return serveMath({ item, seed: `${mockId}:${item.id}` });
}

export type MockShowing = {
  conditions: Pick<MockConditions, "partialCredit" | "shufflesOptions" | "sortsOptions">;
  id: string;
};

/** A mock shows each question's options in an order of its own; show and grade from this item. */
export function showMockChoice({ item, mock }: { item: ChoiceItem; mock: MockShowing }) {
  return mock.conditions.shufflesOptions
    ? showChoiceItem({
        item,
        seed: `${mock.id}:${item.id}`,
        sortsOptions: mock.conditions.sortsOptions === true,
      })
    : item;
}

const NO_EXTRAS = { entry: null, select: null, unit: null };

function toFormatView({ item, mock }: { item: MockItem; mock: MockShowing }) {
  switch (item.format) {
    case "numeric": {
      const version = serveMockMath({ item, mockId: mock.id });
      return { ...NO_EXTRAS, ...toMathQuestionView({ item, version }) };
    }
    case "typed":
      return { ...NO_EXTRAS, ...toTypedQuestionView(item) };
    case "multipleChoice":
    case "trueFalse":
      return { ...NO_EXTRAS, ...toQuestionView(showMockChoice({ item, mock })) };
    default:
      throw new Error("Unknown mock question format.");
  }
}

/** Safe for a running mock: excludes answers and explanations. */
export function toMockQuestionView({
  item,
  mock,
}: {
  item: MockItem;
  mock: MockShowing;
}): Omit<MockQuestion, "area" | "number"> {
  return { ...toFormatView({ item, mock }), set: item.set };
}
