import "server-only";
import { checkPagePicture } from "@zoonk/ai/tasks/people/check-page-picture";
import { type TransactionClient, db, eq, matching, tables } from "@zoonk/db";
import { lockLearner } from "@zoonk/db/learner-writes";
import { getHashedUuid } from "@zoonk/utils/hashed-uuid";
import { getPagePictureFolder } from "@zoonk/utils/page-pictures";
import { claimUsageFor } from "../../entitlements/claim-usage";
import { recordFollowUps } from "../../follow-ups/owe-follow-ups";
import { uploadImage } from "../../images/upload-image";
import { isGooglePicture } from "../_utils/uploaded-picture";
import { owePictureRemoval } from "../publish/page-removal";
import { fetchGooglePicture } from "./_utils/google-picture";
import { preparePicture } from "./_utils/prepare-picture";

/** Null unless others are meant to see a photo that's still Google's. */
async function findShown(client: TransactionClient, userId: string): Promise<string | null> {
  const user = await client.query.users.findFirst({
    columns: { image: true },
    where: { id: userId, profile: { publishedAt: { isNotNull: true }, showsPhoto: true } },
  });

  const image = user?.image ?? null;
  return isGooglePicture(image) ? image : null;
}

type Ask = {
  /** One for each time they asked, so a run tried again is charged once. */
  askId: string;
  userId: string;
};

/**
 * Null when it can't be on a public page: gone from Google, not a picture, refused, or past what they
 * may check today.
 */
async function makeOurs({ askId, source, userId }: Ask & { source: string }) {
  const bytes = await fetchGooglePicture(source);
  const picture = bytes && (await preparePicture({ bytes, kind: "photo" }));

  if (!picture) {
    return null;
  }

  const usage = await claimUsageFor({ kind: "assist", targetId: askId, userId });

  if (usage.status !== "allowed") {
    return null;
  }

  const { refused } = await checkPagePicture({
    analytics: { contentScope: "personal", distinctId: userId },
    image: { data: new Uint8Array(picture.forCheck), mediaType: "image/jpeg" },
  });

  if (refused) {
    return null;
  }

  const { data: url, error } = await uploadImage({
    fileName: `${getPagePictureFolder(userId)}${getHashedUuid(source)}.webp`,
    image: picture.stored,
  });

  if (error) {
    throw error;
  }

  return url;
}

/**
 * Internal, for the follow-ups workflow: the photo from someone's Google account goes through what an
 * upload goes through, and takes the place of Google's address. Whatever they chose meanwhile stands.
 */
export async function keepGooglePhoto({ askId, userId }: Ask): Promise<void> {
  const source = await findShown(db, userId);

  if (!source) {
    return;
  }

  const url = await makeOurs({ askId, source, userId });

  await db.transaction(async (tx) => {
    await lockLearner(tx, { userId });

    if ((await findShown(tx, userId)) !== source) {
      await owePictureRemoval(tx, { pictures: [url], userId });
      return;
    }

    await (url
      ? tx.update(tables.users).set({ image: url }).where(eq(tables.users.id, userId))
      : tx.update(tables.profiles).set({ showsPhoto: false }).where(matching.profiles({ userId })));

    await recordFollowUps({ db: tx, followUps: [{ input: {}, kind: "expirePersonPage" }], userId });
  });
}
