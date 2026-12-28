import "server-only";
import { type TransactionClient, db } from "@zoonk/db";
import { lockLearner } from "@zoonk/db/learner-writes";
import { settlePageMission } from "../../mission/settle-page-mission";
import { expirePage, owePageNotice } from "../../publish/page-notice";
import { type PageWord, checkPageWords } from "../../safety/check-page";
import { type OwnPageWriteResult } from "../write-result";
import { loadOwnPage } from "./own-page";
import { readPageOwner } from "./page-owner";

const MAX_CHECKS = 3;

/**
 * `shows` holds the words others would now read that they couldn't before. `notFound`: not theirs,
 * gone since, or tied to something that isn't. `full`: no room for one more.
 */
export type PageWrite =
  | { changed: boolean; id: string | null; shows?: PageWord[]; status: "saved" }
  | { status: "full" | "notFound" };

export type PageWriter = { tx: TransactionClient; userId: string };

type Write = (writer: PageWriter) => Promise<PageWrite>;

type Refusal = Exclude<PageWrite, { status: "saved" }>;

/** Takes back whatever a write did: it can't be done, or a public page would show unchecked words. */
class RolledBackWriteError extends Error {
  readonly why: Refusal | { status: "unchecked"; words: PageWord[] };

  constructor(why: RolledBackWriteError["why"]) {
    super(`A page's write was taken back: ${why.status}`);
    this.name = "RolledBackWriteError";
    this.why = why;
  }
}

function getKey({ id, text }: PageWord): string {
  return JSON.stringify([id, text]);
}

async function isPublic({ tx, userId }: PageWriter): Promise<boolean> {
  const profile = await tx.query.profiles.findFirst({
    columns: { publishedAt: true },
    where: { userId },
  });

  return Boolean(profile?.publishedAt);
}

async function runWrite({
  checked,
  userId,
  write,
}: {
  checked: ReadonlySet<string>;
  userId: string;
  write: Write;
}): Promise<PageWrite> {
  return db.transaction(async (tx) => {
    await lockLearner(tx, { userId });
    const result = await write({ tx, userId });

    if (result.status !== "saved") {
      throw new RolledBackWriteError(result);
    }

    if (!result.changed) {
      return result;
    }

    if (await isPublic({ tx, userId })) {
      const unchecked = (result.shows ?? []).filter(
        (word) => word.text && !checked.has(getKey(word)),
      );

      if (unchecked.length > 0) {
        throw new RolledBackWriteError({ status: "unchecked", words: unchecked });
      }

      await owePageNotice(tx, { userId });
    }

    await settlePageMission(tx, { userId });
    return result;
  });
}

/**
 * The write itself says which words it would show, so what's checked is what's saved: whenever the
 * page or the row changed since, the words left are checked too before the write counts.
 */
async function writeChecked({
  checked = new Set(),
  checks = 0,
  userId,
  write,
}: {
  checked?: ReadonlySet<string>;
  checks?: number;
  userId: string;
  write: Write;
}): Promise<Exclude<OwnPageWriteResult, { status: "saved" }> | PageWrite> {
  try {
    return await runWrite({ checked, userId, write });
  } catch (error) {
    if (!(error instanceof RolledBackWriteError)) {
      throw error;
    }

    if (error.why.status !== "unchecked") {
      return error.why;
    }

    if (checks === MAX_CHECKS) {
      throw error;
    }

    const { words } = error.why;
    const check = await checkPageWords({ userId, words });

    return check.status === "passed"
      ? writeChecked({
          checked: new Set([...checked, ...words.map((word) => getKey(word))]),
          checks: checks + 1,
          userId,
          write,
        })
      : check;
  }
}

/**
 * Every write to one's own page goes through here: one at a time for each person, so each reads what
 * the last one left, and touching only its own columns.
 */
export async function changeOwnPage(write: Write): Promise<OwnPageWriteResult> {
  const owner = await readPageOwner();

  if (owner.status !== "ready") {
    return owner;
  }

  const { userId } = owner;
  const result = await writeChecked({ userId, write });

  if (result.status !== "saved") {
    return result;
  }

  const { changed, id } = result;

  if (changed) {
    await expirePage({ userId });
  }

  return { change: { changed, id, page: await loadOwnPage(userId) }, status: "saved" };
}
