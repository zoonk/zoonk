import "server-only";
import { randomUUIDv7 } from "node:crypto";
import { type ContentStage } from "@zoonk/db/enums";
import { readHeardMedia, toGivenHeard } from "../../library/items/heard-media";
import { parseItemContent } from "../../library/items/item-content";
import { isStillAsked, toItemImage } from "../../library/items/item-image";
import { readBankQuestions } from "../../library/items/practice-bank";
import { type GivenQuestion } from "./assignment-content";

type Copied = { level: number; question: GivenQuestion; stage: ContentStage | null };
type Media = Awaited<ReturnType<typeof readHeardMedia>>;

function copyRow(
  row: Awaited<ReturnType<typeof readBankQuestions>>[number],
  media: Media,
): Copied | null {
  const { mediaAsset, sourceCitation, stage } = row;
  const stored = parseItemContent(row);

  const picture = toItemImage({
    content: "image" in stored.content ? stored.content : {},
    mediaAsset,
  });

  const heard = toGivenHeard({ language: row.language, media, stored });

  // A child can't answer what has no voice, or an answer with nothing to touch.
  if (
    heard === "missing" ||
    !isStillAsked({ answered: false, item: { ...stored, image: picture } })
  ) {
    return null;
  }

  return {
    level: row.difficulty ?? 0,
    question: {
      ...stored,
      citation: sourceCitation,
      ...(heard && { heard: heard.heard }),
      id: randomUUIDv7(),
      itemId: row.id,
      language: row.language,
      picture: heard ? heard.picture : picture,
      points: 1,
      set: null,
      skillId: row.skillId,
    },
    stage,
  };
}

/** Copies each into what's given, in the order asked for. One that can't be asked anymore is left out. */
export async function copyBankQuestions(itemIds: readonly string[]): Promise<Copied[]> {
  const rows = await readBankQuestions(itemIds);
  const media = await readHeardMedia(rows);

  return itemIds.flatMap((id) => {
    const row = rows.find((item) => item.id === id);
    return (row && copyRow(row, media)) ?? [];
  });
}
