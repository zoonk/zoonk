import "server-only";
import { type TransactionClient, db, matching, tables } from "@zoonk/db";
import { lockLearner } from "@zoonk/db/learner-writes";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getPersonCacheTag } from "../../cache/tags";
import { isGooglePicture, isUploadedPicture } from "../_utils/uploaded-picture";
import { settlePageMission } from "../mission/settle-page-mission";
import { oweGooglePhoto } from "../pictures/owe-google-photo";
import { type PageWriter, changeOwnPage } from "../profile/_utils/change-own-page";
import { readPageOwner } from "../profile/_utils/page-owner";
import { type OwnPageWriteResult } from "../profile/write-result";
import { readPageWords } from "./_utils/page-words";
import { findAdultDay } from "./adult-day";
import { type PagePublicationInput } from "./contract";

/** Whether the page is public: the last of Publish and Make it private decides it. */
const PUBLICATION = ["publication"] as const;

type PublishRefusal =
  | {
      /**
       * `birthMonth` and `birthYear`: the answer that's still missing. `username`: they never finished
       * signing up, which asks for a name and a username.
       */
      needs: "birthMonth" | "birthYear" | "username";
      status: "incomplete";
    }
  | { adultOn: Date; status: "tooYoung" }
  /** Staff took it down, so only staff put it back. */
  | { status: "removed" };

export type PublishPageResult = OwnPageWriteResult | PublishRefusal;

/** The first answer stands, so nobody tries years until one lets them publish. */
async function settleAdultDay({
  input,
  now,
  saved,
  tx,
  userId,
}: PageWriter & {
  input: PagePublicationInput;
  now: Date;
  saved: Date | null;
}): Promise<PublishRefusal | null> {
  const { adultOn, needs } = findAdultDay({ ...input, saved, today: now });

  if (adultOn && adultOn.getTime() !== saved?.getTime()) {
    await tx
      .insert(tables.profiles)
      .values({ adultOn, userId })
      .onConflictDoUpdate({ set: { adultOn }, target: tables.profiles.userId });
  }

  if (needs || !adultOn) {
    return { needs: needs ?? "birthYear", status: "incomplete" };
  }

  if (adultOn > now) {
    await settlePageMission(tx, { userId });
    return { adultOn, status: "tooYoung" };
  }

  return null;
}

/**
 * What keeps the page from being public, whatever its words say. Null when nothing does. Their age is
 * kept from here on, even when the words are refused next.
 */
async function findRefusal({
  input,
  userId,
}: {
  input: PagePublicationInput;
  userId: string;
}): Promise<PublishRefusal | null> {
  return db.transaction(async (tx): Promise<PublishRefusal | null> => {
    await lockLearner(tx, { userId });

    const user = await tx.query.users.findFirst({
      columns: { name: true, username: true },
      where: { id: userId },
      with: { profile: { columns: { adultOn: true, publishedAt: true, removedAt: true } } },
    });

    if (user?.profile?.removedAt) {
      return { status: "removed" };
    }

    if (user?.profile?.publishedAt) {
      return null;
    }

    if (!user?.username || !user.name.trim()) {
      return { needs: "username", status: "incomplete" };
    }

    const saved = user.profile?.adultOn ?? null;
    return settleAdultDay({ input, now: new Date(), saved, tx, userId });
  });
}

/** The sheet they publish from says which skills were tested, so those tests show with them. */
async function showTests(tx: TransactionClient, userId: string): Promise<void> {
  await tx
    .update(tables.profileSkills)
    .set({ showsTest: true })
    .where(
      matching.profileSkills({
        certificate: { testedAt: { isNotNull: true } },
        isShown: true,
        userId,
      }),
    );
}

/** Without a photo now, one they add later waits for its own switch: others read the page by then. */
async function settlePhoto({ tx, userId }: PageWriter): Promise<void> {
  const user = await tx.query.users.findFirst({ columns: { image: true }, where: { id: userId } });
  const image = user?.image ?? null;

  if (isGooglePicture(image)) {
    await oweGooglePhoto({ tx, userId });
  } else if (!isUploadedPicture(image, userId)) {
    await tx
      .update(tables.profiles)
      .set({ showsPhoto: false })
      .where(matching.profiles({ userId }));
  }
}

/** Every word they show passes a check first. */
export async function publishOwnPage(input: PagePublicationInput): Promise<PublishPageResult> {
  const owner = await readPageOwner();

  if (owner.status !== "ready") {
    return owner;
  }

  const refusal = await findRefusal({ input, userId: owner.userId });

  if (refusal) {
    // What they answered about their age is asked no more, on their page and on Learn.
    revalidateCacheTags([getPersonCacheTag(owner.userId)]);
    return refusal;
  }

  return changeOwnPage<PublishRefusal>(
    { about: PUBLICATION, input: "public" },
    async ({ tx, userId }) => {
      const profile = await tx.query.profiles.findFirst({
        columns: { publishedAt: true, removedAt: true },
        where: { userId },
      });

      if (profile?.removedAt) {
        return { status: "removed" };
      }

      if (profile?.publishedAt) {
        return { changed: false, id: null, status: "saved" };
      }

      await tx
        .update(tables.profiles)
        .set({ language: input.language, publishedAt: new Date() })
        .where(matching.profiles({ userId }));

      await showTests(tx, userId);
      await settlePhoto({ tx, userId });
      const shows = (await readPageWords({ client: tx, userId })) ?? [];
      return { changed: true, id: null, shows, status: "saved" };
    },
  );
}

/** Everything stays on it for its owner, whose next Publish checks it all again. */
export async function unpublishOwnPage(): Promise<OwnPageWriteResult> {
  return changeOwnPage({ about: PUBLICATION, input: "private" }, async ({ tx, userId }) => {
    const { rowCount } = await tx
      .update(tables.profiles)
      .set({ publishedAt: null })
      .where(matching.profiles({ publishedAt: { isNotNull: true }, userId }));

    return { changed: Boolean(rowCount), id: null, status: "saved" };
  });
}
