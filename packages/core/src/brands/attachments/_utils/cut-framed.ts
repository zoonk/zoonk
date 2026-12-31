import "server-only";
import { type BrandAttachment, db } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import sharp from "sharp";
import { z } from "zod";
import { readUploadedBlob } from "../../../library/sources/upload-blob";
import { toPartArea, toPartPixels } from "../../../library/steps/contract/picture-part";
import { pictureAreaSchema } from "../../../library/steps/contract/product-screen-schemas";
import { type BrandActor } from "../../_utils/brand-actor";
import { storeAttachment } from "./store-attachment";

const framedSchema = z.looseObject({
  attachment: z.looseObject({ id: uuidSchema() }),
  content: z.looseObject({ frame: pictureAreaSchema, ring: pictureAreaSchema.optional() }),
});

type Framed = z.infer<typeof framedSchema>;

/** The screens inside a change, wherever its kind keeps them, each replaced by what `cut` makes of it. */
async function mapFramed(
  value: unknown,
  cut: (screen: Framed) => Promise<object>,
): Promise<unknown> {
  if (Array.isArray(value)) {
    return Promise.all(value.map((one) => mapFramed(one, cut)));
  }

  if (!isJsonObject(value)) {
    return value;
  }

  const { data: framed } = framedSchema.safeParse(value);

  if (framed) {
    return cut(framed);
  }

  const entries = Object.entries(value).map(
    async ([key, one]) => [key, await mapFramed(one, cut)] as const,
  );

  return Object.fromEntries(await Promise.all(entries));
}

/** A picture sent for a lesson, or null for a clip, one that's live already, and one that isn't theirs. */
async function findSent(id: string, organizationId: string) {
  const [sent, live] = await Promise.all([
    db.query.brandAttachments.findFirst({
      where: { clipUrl: { isNull: true }, id, organizationId },
    }),
    db.query.mediaAssets.findFirst({ columns: { id: true }, where: { id } }),
  ]);

  return live ? null : (sent ?? null);
}

type Sender = Pick<BrandActor, "organizationId" | "userId">;

/** The screen with only the part of its picture it shows. */
async function cutScreen(
  actor: Sender,
  { screen, sent }: { screen: Framed; sent: BrandAttachment },
): Promise<object> {
  const { attachment, content } = screen;
  const { frame, ring, ...words } = content;
  const blob = await readUploadedBlob(sent.url);

  if (!blob) {
    throw new Error(`The picture ${sent.id} has no file`);
  }

  const picture = await sharp(blob.bytes).extract(toPartPixels(frame, sent)).png().toBuffer();
  const part = await storeAttachment({ actor, picture });

  if (!part || "status" in part) {
    throw new Error(`A part of the picture ${sent.id} couldn't be kept`);
  }

  return {
    ...screen,
    attachment: { ...attachment, id: part.id },
    content: { ...words, ...(ring && { ring: toPartArea(ring, frame) }) },
  };
}

/**
 * Whoever crops a picture may be hiding what's outside, such as a customer's name, so only the part
 * they kept is ever reviewed or goes public. Null when nothing was cropped.
 */
export async function cutFramed(
  actor: Sender,
  changes: readonly (readonly unknown[])[],
): Promise<unknown[][] | null> {
  let isCut = false;

  const cut = async (screen: Framed): Promise<object> => {
    const sent = await findSent(screen.attachment.id, actor.organizationId);

    if (!sent) {
      return screen;
    }

    isCut = true;
    return cutScreen(actor, { screen, sent });
  };

  const cutChanges = await Promise.all(
    changes.map((group) => Promise.all(group.map((change) => mapFramed(change, cut)))),
  );

  return isCut ? cutChanges : null;
}
