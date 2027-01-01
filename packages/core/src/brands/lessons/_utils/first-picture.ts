import { z } from "zod";
import { CURRENT_STEPS } from "../../../library/lessons/lesson-versions";
import {
  pictureAreaSchema,
  productVideoSchema,
} from "../../../library/steps/contract/product-screen-schemas";
import { type CourseOpening, type CoverPicture } from "../company-course";

/** How a lesson's first screen with a picture is read. */
export const FIRST_PICTURE = {
  columns: { content: true, position: true },
  limit: 1,
  orderBy: { position: "asc" },
  where: { ...CURRENT_STEPS, mediaAsset: { kind: "image" } },
  with: { mediaAsset: { columns: { height: true, url: true, width: true } } },
} as const;

const framedSchema = z.object({
  frame: pictureAreaSchema.optional(),
  video: productVideoSchema.optional(),
});

type PictureStep = {
  content: unknown;
  position: number;
  mediaAsset: Pick<CoverPicture, "height" | "url" | "width"> | null;
};

export function toCoverPicture(step: PictureStep | undefined): CoverPicture | null {
  return step?.mediaAsset
    ? { ...step.mediaAsset, frame: framedSchema.safeParse(step.content).data?.frame ?? null }
    : null;
}

/** What a lesson opens on, when that's a picture. */
export function toOpening(step: PictureStep | undefined): CourseOpening | null {
  const picture = step?.position === 0 ? toCoverPicture(step) : null;
  const { video = null } = framedSchema.safeParse(step?.content).data ?? {};
  return picture && { picture, video };
}
