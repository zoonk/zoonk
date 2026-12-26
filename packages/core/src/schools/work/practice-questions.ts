import "server-only";
import { randomUUIDv7 } from "node:crypto";
import { type ContentStage } from "@zoonk/db/enums";
import { parseItemContent } from "../../library/items/item-content";
import { isStillAsked, toItemImage } from "../../library/items/item-image";
import { readBankQuestions } from "../../library/items/practice-bank";
import { type GivenQuestion } from "./assignment-content";

/** Copies each into what's given, in the order asked for. One that can't be asked anymore is left out. */
export async function copyBankQuestions(
  itemIds: readonly string[],
): Promise<{ level: number; question: GivenQuestion; stage: ContentStage | null }[]> {
  const rows = await readBankQuestions(itemIds);

  return itemIds.flatMap((id) => {
    const row = rows.find((item) => item.id === id);

    if (!row) {
      return [];
    }

    const { mediaAsset, sourceCitation, stage } = row;
    const stored = parseItemContent(row);

    const picture = toItemImage({
      content: "image" in stored.content ? stored.content : {},
      mediaAsset,
    });

    return isStillAsked({ answered: false, item: { ...stored, image: picture } })
      ? [
          {
            level: row.difficulty ?? 0,
            question: {
              ...stored,
              citation: sourceCitation,
              id: randomUUIDv7(),
              itemId: row.id,
              language: row.language,
              picture,
              points: 1,
              set: null,
              skillId: row.skillId,
            },
            stage,
          },
        ]
      : [];
  });
}
