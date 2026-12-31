import { type BrandAttachment, type TransactionClient } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { ATTACHMENT_LIMITS } from "../../../brands/attachments/contract";
import { toPartPixels } from "../../../library/steps/contract/picture-part";
import { pictureAreaSchema } from "../../../library/steps/contract/product-screen-schemas";
import { type FixScope } from "../../_utils/fix-scope";
import { type Attached, type Screen, type ScreenList } from "./schema";

type Entry = ScreenList["screens"][number];

const optionAttachmentSchema = z.strictObject({
  alt: z.string().trim().min(1),
  attachment: uuidSchema(),
});

/** Nobody drew it, so its prompt only tells it from another picture. */
function toPictureRequest({ alt, id }: { alt: string; id: string }) {
  return { alt, prompt: id };
}

/** Puts the real pictures an entry names on its screen and its options. */
export function setAttachments({ entry, screen }: { entry: Entry; screen: Screen }): void {
  if (entry.attachment) {
    const { id } = entry.attachment;
    const { frame: _frame, ring: _ring, ...words } = screen.content;

    // They're places on a picture, so another one takes only those it comes with.
    screen.content = {
      ...(entry.content ? screen.content : words),
      image: toPictureRequest(entry.attachment),
    };

    screen.mediaAssetId = id;
    screen.pictureAvailableAt = null;
    screen.pictureRedraws = 0;
    screen.pictureRemovedAt = null;
  }

  const { options } = screen.content;

  if (!Array.isArray(options)) {
    return;
  }

  const read = options.map((option) => {
    const { data: picture } = optionAttachmentSchema.safeParse(
      isJsonObject(option) ? option.picture : null,
    );

    return isJsonObject(option) && typeof option.id === "string" && picture
      ? {
          attached: { mediaAssetId: picture.attachment, optionId: option.id },
          option: {
            ...option,
            picture: toPictureRequest({ alt: picture.alt, id: picture.attachment }),
          },
        }
      : { attached: null, option };
  });

  const attached = read.flatMap((row) => row.attached ?? []);

  if (attached.length === 0) {
    return;
  }

  const replaced = new Set(attached.map(({ optionId }) => optionId));

  screen.content = { ...screen.content, options: read.map(({ option }) => option) };

  screen.optionPictures = [
    ...screen.optionPictures.filter(({ optionId }) => !replaced.has(optionId)),
    ...attached,
  ];
}

export function listPictureIds(screen: Screen): string[] {
  return [
    ...(screen.mediaAssetId ? [screen.mediaAssetId] : []),
    ...screen.optionPictures.map(({ mediaAssetId }) => mediaAssetId),
  ];
}

/** What keeps a screen from showing only a part of its new picture. */
function partProblem(screens: readonly Screen[], sent: BrandAttachment): string | null {
  const frames = screens.flatMap(({ content, mediaAssetId }) => {
    const { data: frame } = pictureAreaSchema.safeParse(content.frame);
    return frame && mediaAssetId === sent.id ? [frame] : [];
  });

  if (frames.length > 0 && sent.clipUrl) {
    return `attachment ${sent.id}: a frame would leave the rest of this clip for anyone to find. Crop the clip itself, attach it again and leave the frame out.`;
  }

  const isTooSmall = frames
    .map((frame) => toPartPixels(frame, sent))
    .some(({ height, width }) => Math.max(height, width) < ATTACHMENT_LIMITS.minEdge);

  return isTooSmall
    ? `attachment ${sent.id}: the part its frame shows is too small to read on a phone. Widen the frame, or take the picture closer.`
    : null;
}

/**
 * The real pictures the screens take that no lesson showed before, each with the digest of its
 * files, so an approval signs exactly those. One that's live already is like any other picture.
 */
export async function resolveAttached(
  db: TransactionClient,
  {
    allocated = [],
    before,
    problems,
    scope,
    screens,
    teamOnly,
  }: {
    /** What this same change took when it was proposed, which is still its own. */
    allocated?: readonly Attached[];
    before: readonly Screen[];
    problems: string[];
    scope: FixScope;
    screens: readonly Screen[];
    teamOnly: boolean;
  },
): Promise<Attached[]> {
  const shown = new Set(before.flatMap((screen) => listPictureIds(screen)));

  const asked = [...new Set(screens.flatMap((screen) => listPictureIds(screen)))].filter(
    (id) => !shown.has(id),
  );

  if (asked.length === 0 || scope.kind !== "company") {
    return [];
  }

  const { organizationId } = scope;

  const [rows, live] = await Promise.all([
    db.query.brandAttachments.findMany({ where: { id: { in: asked }, organizationId } }),
    db.query.mediaAssets.findMany({
      columns: { id: true, visibility: true },
      where: { id: { in: asked } },
    }),
  ]);

  return asked.flatMap((id): Attached[] => {
    const row = rows.find((one) => one.id === id);
    const asset = live.find((one) => one.id === id);
    const own = allocated.find((one) => one.id === id);

    if (!row || (asset && !own)) {
      return [];
    }

    if (own && asset?.visibility === "private" && !teamOnly) {
      problems.push(
        `attachment ${id}: a lesson only your team sees has this picture. Attach it again for this one.`,
      );
    } else if (!own && row.batchId) {
      problems.push(
        `attachment ${id}: another suggestion that waits for approval uses this picture. Withdraw that one, or attach the picture again.`,
      );
    } else if (!own && (row.expiresAt === null || row.expiresAt <= new Date())) {
      problems.push(`attachment ${id}: this picture expired. Attach it again.`);
    }

    const problem = partProblem(screens, row);

    if (problem) {
      problems.push(problem);
    }

    return [{ clipDigest: row.clipDigest, digest: row.digest, id, teamOnly }];
  });
}
