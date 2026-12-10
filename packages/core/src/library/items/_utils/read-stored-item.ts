import { type Item, type ItemFormat } from "@zoonk/db";
import { reportFailure } from "@zoonk/utils/logger";
import { type ParsedItemContent, parseItemContent } from "../item-content";

/** Stored content that doesn't match its format is reported and read as null, so the item is left out. */
export function readStoredItem({
  format,
  item,
}: {
  format: ItemFormat;
  item: Pick<Item, "content" | "format" | "id">;
}): ParsedItemContent | null {
  try {
    return parseItemContent({ content: item.content, format });
  } catch (error) {
    reportFailure("Item content doesn't match its format", {
      error,
      key: item.format,
      tags: { "item.id": item.id },
    });

    return null;
  }
}
