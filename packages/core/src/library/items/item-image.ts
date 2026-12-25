import { type MediaAsset } from "@zoonk/db";
import { z } from "zod";

type ItemImageAsset = Pick<MediaAsset, "height" | "url" | "width">;

export const ITEM_IMAGE_INCLUDE = {
  with: { mediaAsset: { columns: { height: true, url: true, width: true } } },
} as const;

export const itemImageSchema = z
  .object({
    alt: z.string().meta({ description: "What the picture shows, for screen readers" }),
    height: z.int().nullable(),
    url: z.string(),
    width: z.int().nullable(),
  })
  .meta({ description: "The question's picture, which its words point at", id: "QuestionImage" });

export type ItemImage = z.infer<typeof itemImageSchema>;

/**
 * A failed check can remove a question's picture after learners were given it: one they already
 * answered still counts, and any other isn't asked.
 */
export function isStillAsked({
  answered,
  item,
}: {
  answered: boolean;
  item: { content: object; image?: ItemImage | null };
}): boolean {
  const lostPicture = "image" in item.content && Boolean(item.content.image) && !item.image;
  return answered || !lostPicture;
}

export function toItemImage({
  content,
  mediaAsset,
}: {
  content: { image?: { alt: string } | null };
  mediaAsset?: ItemImageAsset | null;
}): ItemImage | null {
  const alt = content.image?.alt;

  return mediaAsset && alt
    ? { alt, height: mediaAsset.height, url: mediaAsset.url, width: mediaAsset.width }
    : null;
}
