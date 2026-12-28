import "server-only";
import { type TransactionClient, db, matching, tables } from "@zoonk/db";
import { lockLearner } from "@zoonk/db/learner-writes";
import { settlePageMission } from "../mission/settle-page-mission";
import { loadOwnPage } from "../profile/_utils/own-page";
import { readPageOwner } from "../profile/_utils/page-owner";
import { type OwnPageWriteResult } from "../profile/write-result";
import { type PageWord, checkPageWords } from "../safety/check-page";
import { readPageWords } from "./_utils/page-words";
import { findAdultDay } from "./adult-day";
import { type PagePublicationInput } from "./contract";
import { expirePage, owePageNotice } from "./page-notice";

const MAX_CHECKS = 3;

type PublishRefusal =
  | {
      /** `birthMonth` and `birthYear`: the answer that's still missing. `username`: they have none. */
      needs: "birthMonth" | "birthYear" | "username";
      status: "incomplete";
    }
  | { adultOn: Date; status: "tooYoung" }
  /** Staff took it down, so only staff put it back. */
  | { status: "removed" };

export type PublishPageResult = OwnPageWriteResult | PublishRefusal;

type Attempt =
  | { status: "published" }
  | { status: "unchanged" }
  | { status: "unchecked"; words: PageWord[] }
  | PublishRefusal;

function getKey({ id, text }: PageWord): string {
  return JSON.stringify([id, text]);
}

/** The first answer stands, so nobody tries years until one lets them publish. */
async function settleAdultDay({
  input,
  now,
  tx,
  userId,
}: {
  input: PagePublicationInput;
  now: Date;
  tx: TransactionClient;
  userId: string;
}): Promise<PublishRefusal | { adultOn: Date; status: "adult" }> {
  const profile = await tx.query.profiles.findFirst({
    columns: { adultOn: true },
    where: { userId },
  });

  const saved = profile?.adultOn ?? null;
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

  return adultOn > now ? { adultOn, status: "tooYoung" } : { adultOn, status: "adult" };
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

async function tryPublish({
  checked,
  input,
  userId,
}: {
  checked: ReadonlySet<string>;
  input: PagePublicationInput;
  userId: string;
}): Promise<Attempt> {
  return db.transaction(async (tx): Promise<Attempt> => {
    await lockLearner(tx, { userId });

    const user = await tx.query.users.findFirst({
      columns: { username: true },
      where: { id: userId },
      with: { profile: { columns: { publishedAt: true, removedAt: true } } },
    });

    if (user?.profile?.removedAt) {
      return { status: "removed" };
    }

    if (user?.profile?.publishedAt) {
      return { status: "unchanged" };
    }

    if (!user?.username) {
      return { needs: "username", status: "incomplete" };
    }

    const now = new Date();
    const age = await settleAdultDay({ input, now, tx, userId });

    if (age.status !== "adult") {
      await settlePageMission(tx, { userId });
      return age;
    }

    const words = (await readPageWords({ client: tx, userId })) ?? [];
    const unchecked = words.filter((word) => !checked.has(getKey(word)));

    if (unchecked.length > 0) {
      return { status: "unchecked", words: unchecked };
    }

    await tx
      .update(tables.profiles)
      .set({ language: input.language, publishedAt: now })
      .where(matching.profiles({ userId }));

    await showTests(tx, userId);
    await settlePageMission(tx, { userId });
    await owePageNotice(tx, { userId });
    await settlePageMission(tx, { userId });
    return { status: "published" };
  });
}

/** What's checked is what's published: words that changed while a check ran are checked too. */
async function publishChecked({
  checked = new Set(),
  checks = 0,
  input,
  userId,
}: {
  checked?: ReadonlySet<string>;
  checks?: number;
  input: PagePublicationInput;
  userId: string;
}): Promise<
  | Exclude<Attempt, { status: "unchecked" }>
  | Exclude<Awaited<ReturnType<typeof checkPageWords>>, { status: "passed" }>
> {
  const attempt = await tryPublish({ checked, input, userId });

  if (attempt.status !== "unchecked") {
    return attempt;
  }

  if (checks === MAX_CHECKS) {
    throw new Error("The page kept changing while it was checked");
  }

  const { words } = attempt;
  const check = await checkPageWords({ userId, words });

  return check.status === "passed"
    ? publishChecked({
        checked: new Set([...checked, ...words.map((word) => getKey(word))]),
        checks: checks + 1,
        input,
        userId,
      })
    : check;
}

async function toChange({ changed, userId }: { changed: boolean; userId: string }) {
  return {
    change: { changed, id: null, page: await loadOwnPage(userId) },
    status: "saved" as const,
  };
}

export async function publishOwnPage(input: PagePublicationInput): Promise<PublishPageResult> {
  const owner = await readPageOwner();

  if (owner.status !== "ready") {
    return owner;
  }

  const { userId } = owner;
  const result = await publishChecked({ input, userId });

  if (result.status !== "published" && result.status !== "unchanged") {
    return result;
  }

  await expirePage({ userId });
  return toChange({ changed: result.status === "published", userId });
}

/** Everything stays on it for its owner, whose next Publish checks it all again. */
export async function unpublishOwnPage(): Promise<OwnPageWriteResult> {
  const owner = await readPageOwner();

  if (owner.status !== "ready") {
    return owner;
  }

  const { userId } = owner;

  const changed = await db.transaction(async (tx) => {
    await lockLearner(tx, { userId });

    const { rowCount } = await tx
      .update(tables.profiles)
      .set({ publishedAt: null })
      .where(matching.profiles({ publishedAt: { isNotNull: true }, userId }));

    if (!rowCount) {
      return false;
    }

    await owePageNotice(tx, { userId });
    return true;
  });

  if (changed) {
    await expirePage({ userId });
  }

  return toChange({ changed, userId });
}
