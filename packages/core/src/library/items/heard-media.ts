import "server-only";
import { type Item, db } from "@zoonk/db";
import { findClipUrls } from "../../audio/shared-speech-clips";
import { type CountedPlace, placeCounted } from "../lessons/heard/count-places";
import { listQuestionLines } from "./heard-lines";
import { type HeardPicture, type ParsedItemContent, parseItemContent } from "./item-content";
import { type ItemImage, toItemImage } from "./item-image";

type Choice = Extract<ParsedItemContent, { format: "multipleChoice" }>["content"];

function readHeard(stored: ParsedItemContent): Choice | null {
  return stored.format === "multipleChoice" && stored.content.heard ? stored.content : null;
}

function listPictures({ heard, options }: Choice): HeardPicture[] {
  return [heard?.picture, ...options.map(({ picture }) => picture)].flatMap(
    (picture) => picture ?? [],
  );
}

/** What these questions show and say, read together: every picture by its id, and every clip by its words. */
export async function readHeardMedia(
  rows: readonly Pick<Item, "content" | "format" | "language" | "stage">[],
) {
  const heard = rows.flatMap((row) => {
    const content = row.stage === "firstReaders" ? readHeard(parseItemContent(row)) : null;
    return content ? [{ content, language: row.language }] : [];
  });

  const ids = heard.flatMap(({ content }) =>
    listPictures(content).flatMap(({ assetId }) => assetId ?? []),
  );

  const assets =
    ids.length > 0
      ? await db.query.mediaAssets.findMany({
          columns: { height: true, id: true, url: true, width: true },
          // A picture nobody checked yet, or that has to be checked again, is as good as not drawn.
          where: { checkOwedAt: { isNull: true }, id: { in: [...new Set(ids)] } },
        })
      : [];

  const clips = await Promise.all(
    [...Map.groupBy(heard, ({ language }) => language)].map(
      async ([language, group]) =>
        [
          language,
          await findClipUrls({
            language,
            texts: group.flatMap(({ content }) =>
              listQuestionLines({ language, question: content }),
            ),
          }),
        ] as const,
    ),
  );

  return { assets: new Map(assets.map((asset) => [asset.id, asset])), clips: new Map(clips) };
}

/**
 * A heard question's pictures and clips, as they are now. Null for one somebody reads, and `missing` when a child
 * would have nothing to touch or nothing to hear.
 */
export function toGivenHeard({
  language,
  media: { assets, clips },
  stored,
}: {
  language: string;
  media: Awaited<ReturnType<typeof readHeardMedia>>;
  stored: ParsedItemContent;
}):
  | {
      heard: {
        answers: { nameUrl: string; picture: ItemImage; reasonUrl: string }[];
        count: CountedPlace[];
        questionUrl: string;
      };
      picture: ItemImage | null;
    }
  | "missing"
  | null {
  const content = readHeard(stored);

  if (!content) {
    return null;
  }

  const urls = clips.get(language) ?? new Map<string, string>();

  const show = (picture: HeardPicture | null | undefined) =>
    picture
      ? toItemImage({
          content: { image: { alt: picture.alt } },
          mediaAsset: assets.get(picture.assetId ?? ""),
        })
      : null;

  const answers = content.options.flatMap(({ picture, reason, text }) => {
    const shown = show(picture);
    const nameUrl = urls.get(text);
    const reasonUrl = urls.get(reason);
    return shown && nameUrl && reasonUrl ? [{ nameUrl, picture: shown, reasonUrl }] : [];
  });

  const asked = content.heard?.picture;
  const picture = show(asked);
  const questionUrl = urls.get(content.question);

  return answers.length < content.options.length || !questionUrl || (asked && !picture)
    ? "missing"
    : {
        heard: {
          answers,
          count: asked?.counted ? placeCounted({ counted: asked.counted, language, urls }) : [],
          questionUrl,
        },
        picture,
      };
}
