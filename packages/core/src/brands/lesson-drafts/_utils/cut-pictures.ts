import "server-only";
import { db } from "@zoonk/db";
import sharp from "sharp";
import { readUploadedBlob } from "../../../library/sources/upload-blob";
import { type PictureArea } from "../../../library/steps/contract/product-screen-schemas";
import { type BrandActor } from "../../_utils/brand-actor";
import { storeAttachment } from "../../attachments/_utils/store-attachment";
import { type DraftScreen, type LessonDraft, type ScreenOf } from "../draft-contract";

type FramedScreen = ScreenOf<"picture"> & { frame: PictureArea; pictureId: string };

function isFramed(screen: DraftScreen): screen is FramedScreen {
  return screen.type === "picture" && screen.frame !== null && screen.pictureId !== null;
}

/** The ring where it was, counted from the part that's left. */
function moveRing(ring: PictureArea | null, frame: PictureArea): PictureArea | null {
  return (
    ring && {
      height: Math.min(1, ring.height / frame.height),
      width: Math.min(1, ring.width / frame.width),
      x: Math.max(0, (ring.x - frame.x) / frame.width),
      y: Math.max(0, (ring.y - frame.y) / frame.height),
    }
  );
}

async function cutPart(url: string, frame: PictureArea): Promise<Uint8Array> {
  const blob = await readUploadedBlob(url);

  if (!blob) {
    throw new Error("A draft's picture has no file");
  }

  const picture = sharp(blob.bytes);
  const { height, width } = await picture.metadata();
  const left = Math.round(frame.x * width);
  const top = Math.round(frame.y * height);

  return picture
    .extract({
      height: Math.min(height - top, Math.max(1, Math.round(frame.height * height))),
      left,
      top,
      width: Math.min(width - left, Math.max(1, Math.round(frame.width * width))),
    })
    .png()
    .toBuffer();
}

/**
 * Whoever crops a picture may be hiding what's outside, such as a customer's name, so only the part
 * they kept ever goes public. A picture that's live already, and a clip, keep their frame. Null when
 * a part is too small to use.
 */
export async function cutPictures(
  draft: LessonDraft,
  actor: BrandActor,
): Promise<LessonDraft | null> {
  const framed = draft.screens.filter((screen) => isFramed(screen));

  const sent = await db.query.brandAttachments.findMany({
    columns: { id: true, url: true },
    where: {
      clipUrl: { isNull: true },
      id: { in: framed.map(({ pictureId }) => pictureId) },
      organizationId: actor.organizationId,
    },
  });

  const live = await db.query.mediaAssets.findMany({
    columns: { id: true },
    where: { id: { in: sent.map(({ id }) => id) } },
  });

  const screens = await Promise.all(
    draft.screens.map(async (screen): Promise<DraftScreen | null> => {
      const picture =
        isFramed(screen) && !live.some(({ id }) => id === screen.pictureId)
          ? sent.find(({ id }) => id === screen.pictureId)
          : null;

      if (!picture || !isFramed(screen)) {
        return screen;
      }

      const cut = await storeAttachment({
        actor,
        picture: await cutPart(picture.url, screen.frame),
      });

      return cut && !("status" in cut)
        ? { ...screen, frame: null, pictureId: cut.id, ring: moveRing(screen.ring, screen.frame) }
        : null;
    }),
  );

  const kept = screens.filter((screen) => screen !== null);
  return kept.length === screens.length ? { ...draft, screens: kept } : null;
}
