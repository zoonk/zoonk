import "server-only";
import { type TransactionClient, db } from "@zoonk/db";
import { lockLearner } from "@zoonk/db/learner-writes";
import { revalidateCacheTags } from "../../../cache/revalidate-cache-tags";
import { getPersonCacheTag } from "../../../cache/tags";
import { type RefusedUsage } from "../../../entitlements/contract";
import { getSession } from "../../../users/get-session";
import { type OwnPageChange } from "../contract";
import { type OwnPageRefusal } from "../get-own-page";
import { loadOwnPage } from "./own-page";
import { type PageWord, checkShownWords } from "./public-edits";

const MAX_CHECKS = 3;

/**
 * `shows` holds the words others would now read that they couldn't before. `notFound`: not theirs,
 * gone since, or tied to something that isn't. `full`: no room for one more.
 */
export type PageWrite =
  | { changed: boolean; id: string | null; shows?: PageWord[]; status: "saved" }
  | { status: "full" | "notFound" };

export type OwnPageWriteResult =
  | OwnPageRefusal
  | RefusedUsage
  | { change: OwnPageChange; status: "saved" }
  | { ids: string[]; status: "refused" }
  | { status: "full" | "notFound" };

export type PageWriter = { tx: TransactionClient; userId: string };

type Write = (writer: PageWriter) => Promise<PageWrite>;

/** Takes the write back: a public page would have shown words nothing checked. */
class UncheckedWordsError extends Error {
  readonly words: PageWord[];

  constructor(words: PageWord[]) {
    super("These words would show unchecked");
    this.name = "UncheckedWordsError";
    this.words = words;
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

    if (result.status !== "saved" || !result.shows) {
      return result;
    }

    const unchecked = result.shows.filter((word) => word.text && !checked.has(getKey(word)));

    if (unchecked.length > 0 && (await isPublic({ tx, userId }))) {
      throw new UncheckedWordsError(unchecked);
    }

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
    if (!(error instanceof UncheckedWordsError) || checks === MAX_CHECKS) {
      throw error;
    }

    const { words } = error;
    const check = await checkShownWords({ userId, words });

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
  const session = await getSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  if (session.user.isAnonymous) {
    return { status: "accountNeeded" };
  }

  const userId = session.user.id;
  const result = await writeChecked({ userId, write });

  if (result.status !== "saved") {
    return result;
  }

  const { changed, id } = result;

  if (changed) {
    revalidateCacheTags([getPersonCacheTag(userId)]);
  }

  return { change: { changed, id, page: await loadOwnPage(userId) }, status: "saved" };
}
