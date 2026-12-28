import "server-only";
import { type TransactionClient, db } from "@zoonk/db";
import { lockLearner } from "@zoonk/db/learner-writes";
import { settlePageMission } from "../../mission/settle-page-mission";
import { expirePage, owePageNotice } from "../../publish/page-notice";
import { settleWordsCheck } from "../../safety/check-change";
import { type PageWord } from "../../safety/refused-words";
import {
  type AskedCheck,
  type PageChange,
  askForCheck,
  endWaiting,
  findWaitingChange,
  overtakeWaiting,
  toPageChange,
} from "../../safety/waiting-changes";
import { type OwnPageWriteResult } from "../write-result";
import { loadOwnPage } from "./own-page";
import { readPageOwner } from "./page-owner";

const MAX_CHECKS = 3;

export type SavedWrite = {
  changed: boolean;
  id: string | null;
  /** The words others would now read that they couldn't before. */
  shows?: PageWord[];
  status: "saved";
};

/** `notFound`: not theirs, gone since, or tied to something that isn't. `full`: no room for one more. */
export type PageWrite = SavedWrite | { status: "full" | "notFound" };

export type PageWriter = { tx: TransactionClient; userId: string };

/** What any of these writes, and this one alone, can answer when it can't be done. */
type Impossible<Refusal> = Exclude<PageWrite, SavedWrite> | Refusal;

/** `about`: what's still this write's to decide, all of it unless a later one decided some meanwhile. */
type Write<Refusal> = (
  writer: PageWriter & { about: readonly string[] },
) => Promise<PageWrite | Refusal>;

type Tried<Refusal> =
  | { result: Impossible<Refusal>; status: "impossible" }
  | { result: SavedWrite; status: "saved" }
  | { status: "unchecked"; words: PageWord[] };

/** Takes back whatever a write did: it can't be done, or a public page would show unchecked words. */
class RolledBackWriteError<Refusal> extends Error {
  readonly why: Exclude<Tried<Refusal>, { status: "saved" }>;

  constructor(why: RolledBackWriteError<Refusal>["why"]) {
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

type Answer = { status: string };

function isSaved<Result extends Answer>(result: Result | SavedWrite): result is SavedWrite {
  return result.status === "saved";
}

async function tryWrite<Refusal extends Answer>({
  about,
  checked,
  tx: outer,
  userId,
  write,
}: PageWriter & {
  about: readonly string[];
  checked: ReadonlySet<string>;
  write: Write<Refusal>;
}): Promise<Tried<Refusal>> {
  try {
    return await outer.transaction(async (tx) => {
      const wasPublic = await isPublic({ tx, userId });
      const result = await write({ about, tx, userId });

      if (!isSaved(result)) {
        throw new RolledBackWriteError<Refusal>({ result, status: "impossible" });
      }

      if (!result.changed) {
        return { result, status: "saved" };
      }

      const isPublicNow = await isPublic({ tx, userId });

      const words = isPublicNow
        ? (result.shows ?? []).filter((word) => word.text && !checked.has(getKey(word)))
        : [];

      if (words.length > 0) {
        throw new RolledBackWriteError<Refusal>({ status: "unchecked", words });
      }

      if (wasPublic || isPublicNow) {
        await owePageNotice(tx, { userId });
      }

      await settlePageMission(tx, { userId });
      return { result, status: "saved" };
    });
  } catch (error) {
    if (error instanceof RolledBackWriteError) {
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Only this write throws one in here.
      return (error as RolledBackWriteError<Refusal>).why;
    }

    throw error;
  }
}

type Attempt<Refusal> =
  | Exclude<Tried<Refusal>, { status: "unchecked" }>
  | { asked: AskedCheck; status: "asked"; words: PageWord[] }
  /** The same change sent twice was made already, or a later one decided it. */
  | { status: "settled" };

async function attempt<Refusal extends Answer>({
  change,
  checked,
  isAgain,
  write,
}: {
  change: PageChange;
  checked: ReadonlySet<string>;
  isAgain: boolean;
  write: Write<Refusal>;
}): Promise<Attempt<Refusal>> {
  const { userId } = change;

  return db.transaction(async (tx): Promise<Attempt<Refusal>> => {
    await lockLearner(tx, { userId });
    const waiting = isAgain ? await findWaitingChange(change, tx) : null;

    if (isAgain && !waiting) {
      return { status: "settled" };
    }

    const about = waiting?.about ?? change.about;
    const tried = await tryWrite({ about, checked, tx, userId, write });

    if (tried.status === "impossible") {
      await endWaiting(tx, change);
      return tried;
    }

    await overtakeWaiting(tx, { ...change, about });

    if (tried.status === "saved") {
      await endWaiting(tx, change);
      return tried;
    }

    const { words } = tried;
    const asked = await askForCheck(tx, { change: { ...change, about }, subject: words });
    return { asked, status: "asked", words };
  });
}

/**
 * The write itself says which words it would show, so what's checked is what's saved: whenever the
 * page or the row changed since, the words left are checked too before the write counts.
 */
async function writeChecked<Refusal extends Answer>({
  change,
  checked = new Set(),
  checks = 0,
  isAgain = false,
  write,
}: {
  change: PageChange;
  checked?: ReadonlySet<string>;
  checks?: number;
  isAgain?: boolean;
  write: Write<Refusal>;
}): Promise<Exclude<OwnPageWriteResult, { status: "saved" }> | Impossible<Refusal> | SavedWrite> {
  const tried = await attempt({ change, checked, isAgain, write });

  if (tried.status === "settled") {
    return { changed: false, id: null, status: "saved" };
  }

  if (tried.status !== "asked") {
    return tried.result;
  }

  if (checks === MAX_CHECKS) {
    throw new Error("The page kept changing while it was checked");
  }

  const { asked, words } = tried;
  const check = await settleWordsCheck({ asked, change, words });

  if (check.status === "followed") {
    return writeChecked({ change, checked, checks, isAgain: true, write });
  }

  return check.status === "passed"
    ? writeChecked({
        change,
        checked: new Set([...checked, ...words.map((word) => getKey(word))]),
        checks: checks + 1,
        isAgain: true,
        write,
      })
    : check;
}

/**
 * Every write to one's own page goes through here: one at a time for each person, so each reads what
 * the last one left, and touching only its own columns. `about` names what it decides and `input` is
 * what it says about it: once a later write decides the same thing, one still being checked doesn't.
 */
export async function changeOwnPage<Refusal extends Answer = never>(
  { about, input }: { about: readonly string[]; input: unknown },
  write: Write<NoInfer<Refusal>>,
): Promise<Impossible<Refusal> | OwnPageWriteResult> {
  const owner = await readPageOwner();

  if (owner.status !== "ready") {
    return owner;
  }

  const { userId } = owner;
  const result = await writeChecked({ change: toPageChange({ about, input, userId }), write });

  if (!isSaved(result)) {
    return result;
  }

  const { changed, id } = result;

  if (changed) {
    await expirePage({ userId });
  }

  return { change: { changed, id, page: await loadOwnPage(userId) }, status: "saved" };
}
