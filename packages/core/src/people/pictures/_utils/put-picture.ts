import "server-only";
import { checkPagePicture } from "@zoonk/ai/tasks/people/check-page-picture";
import { type TransactionClient, db, eq, tables } from "@zoonk/db";
import { lockLearner } from "@zoonk/db/learner-writes";
import { getHashedUuid } from "@zoonk/utils/hashed-uuid";
import { getPagePictureFolder } from "@zoonk/utils/page-pictures";
import { revalidateCacheTags } from "../../../cache/revalidate-cache-tags";
import { getUserSessionCacheTag } from "../../../cache/tags";
import { claimAssist } from "../../../entitlements/claim-usage";
import { type RefusedUsage, isRefusedUsage } from "../../../entitlements/contract";
import { uploadImage } from "../../../images/upload-image";
import { settlePageMission } from "../../mission/settle-page-mission";
import { expirePage, owePageNotice } from "../../publish/page-notice";
import { owePictureRemoval } from "../../publish/page-removal";
import {
  type PageChange,
  askForCheck,
  claimChange,
  endWaiting,
  findWaitingChange,
  followCheck,
  overtakeWaiting,
  runOwnCheck,
  toPageChange,
} from "../../safety/waiting-changes";

export type PictureTarget = { kind: "photo" } | { id: string; kind: "project" };

export type Place = { target: PictureTarget; userId: string };

async function readCurrent(
  { target, userId }: Place,
  client: TransactionClient,
): Promise<{ url: string | null } | null> {
  if (target.kind === "photo") {
    const user = await client.query.users.findFirst({
      columns: { image: true },
      where: { id: userId },
    });

    return user ? { url: user.image } : null;
  }

  const project = await client.query.projects.findFirst({
    columns: { imageUrl: true },
    where: { id: target.id, userId },
  });

  return project ? { url: project.imageUrl } : null;
}

/** Choosing a photo shows it, except on a page others read already: there its own switch decides. */
async function showNewPhoto({ tx, userId }: { tx: TransactionClient; userId: string }) {
  await tx
    .insert(tables.profiles)
    .values({ showsPhoto: true, userId })
    .onConflictDoUpdate({ set: { showsPhoto: true }, target: tables.profiles.userId });
}

/** What's decided when a picture is chosen or taken off. */
export function toPictureChange({
  input,
  target,
  userId,
}: Place & { input: string | null }): PageChange {
  const about = [target.kind === "photo" ? "photo" : `${target.id}:picture`];
  return toPageChange({ about, input, userId });
}

type Replaced = { status: "gone" } | { status: "overtaken" } | { hadOne: boolean; status: "put" };

/**
 * Puts `url` there, or takes the picture off. `gone`: there's no such project anymore. `overtaken`:
 * they chose another picture, or took it off, while this one was being checked.
 */
export async function replacePicture({
  change,
  isChecked,
  isChosen,
  target,
  url,
  userId,
}: Place & {
  change: PageChange;
  isChecked: boolean;
  /** They picked it just now. One their account came with leaves the photo's switch as they set it. */
  isChosen: boolean;
  url: string | null;
}): Promise<Replaced> {
  return db.transaction(async (tx): Promise<Replaced> => {
    await lockLearner(tx, { userId });

    if (isChecked && !(await findWaitingChange(change, tx))) {
      return { status: "overtaken" };
    }

    const current = await readCurrent({ target, userId }, tx);
    await overtakeWaiting(tx, change);
    await endWaiting(tx, change);

    if (!current) {
      return { status: "gone" };
    }

    const profile = await tx.query.profiles.findFirst({
      columns: { publishedAt: true },
      where: { userId },
    });

    if (target.kind === "photo") {
      await tx.update(tables.users).set({ image: url }).where(eq(tables.users.id, userId));

      if (url && isChosen && !profile?.publishedAt) {
        await showNewPhoto({ tx, userId });
      }
    } else {
      await tx
        .update(tables.projects)
        .set({ imageUrl: url })
        .where(eq(tables.projects.id, target.id));
    }

    if (profile?.publishedAt) {
      await owePageNotice(tx, { userId });
    }

    await owePictureRemoval(tx, { pictures: [current.url], userId });
    await settlePageMission(tx, { userId });
    return { hadOne: current.url !== null, status: "put" };
  });
}

export async function expirePicture(userId: string) {
  revalidateCacheTags([getUserSessionCacheTag(userId)]);
  await expirePage({ userId });
}

/** Where it came from is in the name, so a request sent again finds what the first one made. */
export function getPictureName({ source, userId }: { source: string; userId: string }): string {
  return `${getPagePictureFolder(userId)}${getHashedUuid(source)}.webp`;
}

function isMadeFrom({ name, url }: { name: string; url: string | null }): boolean {
  return Boolean(url?.includes(name.replace(/\.webp$/u, "")));
}

type Prepared = Place & {
  change: PageChange;
  /** Its two sizes: one for the check and one to keep. */
  forCheck: Buffer;
  isChosen: boolean;
  name: string;
  stored: Buffer;
};

type PictureCheck = RefusedUsage | { status: "passed" } | { status: "pictureRefused" };

async function checkPicture({
  checkId,
  forCheck,
  userId,
}: Pick<Prepared, "forCheck" | "userId"> & { checkId: string }): Promise<PictureCheck> {
  const usage = await claimAssist(checkId);

  if (isRefusedUsage(usage)) {
    return usage;
  }

  if (usage.status !== "allowed") {
    throw new Error("Only a signed-in person's pictures are checked");
  }

  const { refused } = await checkPagePicture({
    analytics: { contentScope: "personal", distinctId: userId },
    image: { data: new Uint8Array(forCheck), mediaType: "image/jpeg" },
  });

  return { status: refused ? "pictureRefused" : "passed" };
}

async function storePicture({
  change,
  isChosen,
  name,
  stored,
  target,
  userId,
}: Omit<Prepared, "forCheck">): Promise<Replaced> {
  const { data: url, error } = await uploadImage({ fileName: name, image: stored });

  if (error) {
    throw error;
  }

  const replaced = await replacePicture({ change, isChecked: true, isChosen, target, url, userId });

  if (replaced.status !== "put") {
    await owePictureRemoval(db, { pictures: [url], userId });
  }

  return replaced;
}

/** Of one upload sent twice, the first is checked, and the second waits for its answer. */
export async function putPicture(
  picture: Prepared,
): Promise<Exclude<PictureCheck, { status: "passed" }> | Replaced> {
  const { change, forCheck, stored, userId } = picture;

  const asked = await db.transaction(async (tx) => {
    await lockLearner(tx, { userId });

    return (await findWaitingChange(change, tx))
      ? askForCheck(tx, { change, subject: stored.toString("base64") })
      : null;
  });

  if (!asked) {
    return { status: "overtaken" };
  }

  if (asked.status === "theirs") {
    await followCheck(change, asked.checkId);
    return putPicture(picture);
  }

  const check: PictureCheck =
    asked.status === "answered"
      ? { status: asked.refused.includes(true) ? "pictureRefused" : "passed" }
      : await runOwnCheck({
          check: () => checkPicture({ checkId: asked.checkId, forCheck, userId }),
          checkId: asked.checkId,
          toAnswer: (result) => (isRefusedUsage(result) ? null : [result.status !== "passed"]),
          userId,
        });

  return check.status === "passed" ? storePicture(picture) : check;
}

/** From here on, a picture chosen after this one overtakes it, however long this one takes to read. */
export async function claimPlace({
  change,
  name,
  target,
  userId,
}: Place & { change: PageChange; name: string }): Promise<"claimed" | "gone" | "put"> {
  return db.transaction(async (tx) => {
    await lockLearner(tx, { userId });
    const current = await readCurrent({ target, userId }, tx);

    if (!current) {
      return "gone";
    }

    if (isMadeFrom({ name, url: current.url })) {
      return "put";
    }

    await claimChange(tx, change);
    return "claimed";
  });
}
