import "server-only";
import { type LawText, asc, db, matching, sameAs, sql, tables } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { sha256 } from "@zoonk/utils/sha256";
import { summarizeTextChange } from "../../library/sources/text-change";
import { getStaffSessionUser } from "../../staff/_utils/staff-session";
import { type LawCard } from "../requirement-contract";
import { lawCards } from "../requirements";

/** A day under a week, so a daily sweep reads each page on the same day of every week. */
const READ_EVERY_DAYS = 6.5;

const FAILURES_BEFORE_ASKING = 3;

const OPEN_BY_HAND_EVERY_DAYS = 90;

/** A page that shrinks to less than this of what it said didn't change: something stands in its place. */
const LEAST_SHARE = 0.1;

type CitedPage = { cards: readonly LawCard[]; name: string; readOn: string; url: string };

function listCitedPages(): CitedPage[] {
  const cited = lawCards.flatMap((card) => card.texts.map((text) => ({ card, text })));

  return [...Map.groupBy(cited, ({ text }) => text.url)].flatMap(([url, [first, ...rest]]) =>
    first
      ? [
          {
            cards: [first, ...rest].map(({ card }) => card),
            name: first.text.name,
            readOn: first.text.readOn,
            url,
          },
        ]
      : [],
  );
}

export async function listDueLawPages({ now }: { now: Date }): Promise<string[]> {
  const urls = listCitedPages().map(({ url }) => url);

  const recent = await db.query.lawTexts.findMany({
    columns: { url: true },
    where: {
      updatedAt: { gt: new Date(now.getTime() - READ_EVERY_DAYS * MS_PER_DAY) },
      url: { in: [...urls] },
    },
  });

  const isRecent = new Set(recent.map(({ url }) => url));
  return urls.filter((url) => !isRecent.has(url));
}

function toRead(kept: LawText | null, { now, words }: { now: Date; words: string }) {
  const read = { failures: 0, readAt: now };
  const textHash = sha256(words);

  if (!kept?.textHash) {
    return { ...read, textHash, words };
  }

  return kept.textHash === textHash
    ? { ...read, changedAt: null, changedWords: null }
    : { ...read, changedAt: kept.changedAt ?? now, changedWords: words };
}

/**
 * The first reading is what later ones are compared with. A difference waits for staff and changes nothing by
 * itself: no card, no course, no date.
 */
export async function saveLawPage({
  now,
  url,
  words,
}: {
  now: Date;
  url: string;
  words: string | null;
}): Promise<void> {
  const kept = await db.query.lawTexts.findFirst({ where: { url } });

  const least = (kept?.words?.length ?? 0) * LEAST_SHARE;

  // No answer says neither that the page changed nor that it's the same.
  if (words === null || words.length < least) {
    await db
      .insert(tables.lawTexts)
      .values({ failures: 1, updatedAt: now, url })
      .onConflictDoUpdate({
        set: { failures: sql`${tables.lawTexts.failures} + ${1}`, updatedAt: now },
        target: tables.lawTexts.url,
      });

    return;
  }

  const read = { ...toRead(kept ?? null, { now, words }), updatedAt: now };

  await db
    .insert(tables.lawTexts)
    .values({ ...read, url })
    .onConflictDoUpdate({ set: read, target: tables.lawTexts.url });
}

type PageState = Pick<LawText, "changedAt" | "failures" | "readAt" | "textHash" | "url">;

function getLastRead({ page, text }: { page: CitedPage; text: PageState }): Date {
  return text.readAt ?? new Date(page.readOn);
}

/** One that used to answer us and stopped is opened at once, and one that never did, every three months. */
function wantsAPerson({
  now,
  page,
  text,
}: {
  now: Date;
  page: CitedPage;
  text: PageState;
}): boolean {
  const age = now.getTime() - getLastRead({ page, text }).getTime();

  return (
    text.failures >= FAILURES_BEFORE_ASKING &&
    (text.textHash !== null || age > OPEN_BY_HAND_EVERY_DAYS * MS_PER_DAY)
  );
}

async function findWaiting(now: Date) {
  const pages = new Map(listCitedPages().map((page) => [page.url, page]));

  const texts = await db.query.lawTexts.findMany({
    columns: { changedWords: false, words: false },
    orderBy: (row) => [asc(row.changedAt), asc(row.url)],
    where: {
      OR: [{ changedAt: { isNotNull: true } }, { failures: { gte: FAILURES_BEFORE_ASKING } }],
      url: { in: [...pages.keys()] },
    },
  });

  return texts.flatMap((text) => {
    const page = pages.get(text.url);
    const isWaiting = page && (text.changedAt !== null || wantsAPerson({ now, page, text }));
    return isWaiting ? [{ page, text }] : [];
  });
}

/** Internal bridge for Admin's inbox, which checks staff itself. */
export async function countLawChanges(now: Date): Promise<{ count: number; oldest: Date | null }> {
  const waiting = await findWaiting(now);
  const days = waiting.map((one) => Number(one.text.changedAt ?? getLastRead(one)));
  return { count: waiting.length, oldest: days.length > 0 ? new Date(Math.min(...days)) : null };
}

export type LawChange = {
  cards: { id: string; name: string }[];
  changedAt: Date | null;
  hash: string | null;
  /** The lines that went, after a minus, and those that came, after a plus. Null: only a person can open it. */
  lines: string[] | null;
  name: string;
  readOn: Date;
  url: string;
};

export async function listLawChanges({ now }: { now: Date }) {
  const staff = await getStaffSessionUser();

  if (staff.status !== "ready") {
    return staff;
  }

  const waiting = await findWaiting(now);

  const said = await db.query.lawTexts.findMany({
    columns: { changedWords: true, url: true, words: true },
    where: { changedAt: { isNotNull: true }, url: { in: waiting.map(({ page }) => page.url) } },
  });

  const saidAt = new Map(said.map((text) => [text.url, text]));

  const changes = waiting.map(({ page, text }): LawChange => {
    const { changedWords = null, words = null } = saidAt.get(page.url) ?? {};

    return {
      cards: page.cards.map(({ id, name }) => ({ id, name: name.en })),
      changedAt: text.changedAt,
      hash: changedWords && sha256(changedWords),
      lines: changedWords
        ? (summarizeTextChange({ current: changedWords, previous: words })?.split("\n") ?? [])
        : null,
      name: page.name,
      readOn: getLastRead({ page, text }),
      url: page.url,
    };
  });

  return { changes, status: "ready" as const };
}

export async function settleLawChange({
  hash,
  now,
  url,
}: {
  hash: string | null;
  now: Date;
  url: string;
}) {
  const staff = await getStaffSessionUser();

  if (staff.status !== "ready") {
    return staff;
  }

  const text = await db.query.lawTexts.findFirst({ where: { url } });
  const { changedWords = null } = text ?? {};

  if (!text || (changedWords && sha256(changedWords)) !== hash) {
    return { status: "changedAgain" as const };
  }

  const count =
    (
      await db
        .update(tables.lawTexts)
        .set({
          changedAt: null,
          changedWords: null,
          failures: 0,
          readAt: now,
          ...(changedWords
            ? { textHash: hash, words: changedWords }
            : { textHash: null, words: null }),
        })
        .where(matching.lawTexts({ changedWords: sameAs(changedWords), url }))
    ).rowCount ?? 0;

  return { status: count > 0 ? ("settled" as const) : ("changedAgain" as const) };
}
