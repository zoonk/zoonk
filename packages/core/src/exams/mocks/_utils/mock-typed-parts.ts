import "server-only";
import { type Filter, type ItemFormat, and, prisma } from "@zoonk/db";
import { type MockTypedPart } from "../mock-left-out";
import { getFormatFilter } from "./mock-candidates";

const TYPED_PARTS: Partial<Record<ItemFormat, MockTypedPart>> = {
  numeric: "numeric",
  typed: "shortAnswer",
};

async function listTypedParts(where: Filter<"Item">): Promise<MockTypedPart[]> {
  const rows = await prisma.orm.public.Item.where(where)
    .where(getFormatFilter(["numeric", "typed"]))
    .select("format")
    .distinct("format")
    .all();

  return rows.flatMap((row) => TYPED_PARTS[row.format] ?? []);
}

export function loadBankTypedParts(examBlueprintId: string | null): Promise<MockTypedPart[]> {
  return examBlueprintId
    ? listTypedParts((item) =>
        and(
          item.examBlueprintId.eq(examBlueprintId),
          item.mockOnly.eq(true),
          item.retiredAt.isNull(),
        ),
      )
    : Promise.resolve([]);
}

/** Cached for GET readers; use `loadBankTypedParts` for a fresh write precondition. */
export async function getBankTypedParts(examBlueprintId: string | null): Promise<MockTypedPart[]> {
  "use cache";

  return loadBankTypedParts(examBlueprintId);
}

export function loadAskedTypedParts(itemIds: readonly string[]): Promise<MockTypedPart[]> {
  return listTypedParts((item) => item.id.in([...itemIds]));
}
