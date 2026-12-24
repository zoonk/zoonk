import "server-only";
import { createHash } from "node:crypto";
import { type LawText, prisma } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { summarizeTextChange } from "../../library/sources/text-change";
import { getStaffSessionUser } from "../../staff/_utils/staff-session";
import { type LawCard } from "../requirement-contract";
import { lawCards } from "../requirements";

/** A day under a week, so a daily sweep reads each page on the same day of every week. */
const READ_EVERY_DAYS = 6.5;

/** Read in a row and refused, before staff are asked to open it. One bad day isn't news. */
const FAILURES_BEFORE_ASKING = 3;

/** How often a person opens a page that only answers to one. */
const OPEN_BY_HAND_EVERY_DAYS = 90;

function hashText(words: string): string {
  return createHash("sha256").update(words).digest("hex");
}

/** The official page of a law, and the cards that say what it asks. */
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

/** The official pages it's time to read again: each one our cards cite, once a week. */
export async function listDueLawPages({ now }: { now: Date }): Promise<string[]> {
  const urls = listCitedPages().map(({ url }) => url);

  const recent = await prisma.lawText.findMany({
    select: { url: true },
    where: {
      updatedAt: { gt: new Date(now.getTime() - READ_EVERY_DAYS * MS_PER_DAY) },
      url: { in: urls },
    },
  });

  const isRecent = new Set(recent.map(({ url }) => url));
  return urls.filter((url) => !isRecent.has(url));
}

function toRead(kept: LawText | null, { now, words }: { now: Date; words: string }) {
  const read = { failures: 0, readAt: now };
  const textHash = hashText(words);

  if (!kept?.textHash) {
    return { ...read, textHash, words };
  }

  return kept.textHash === textHash
    ? { ...read, changedAt: null, changedWords: null }
    : { ...read, changedAt: kept.changedAt ?? now, changedWords: words };
}

/**
 * Keeps what a page said. The first reading is what later ones are compared with. A difference waits for staff and
 * changes nothing by itself: no card, no course, no date.
 */
export async function saveLawPage({
  now,
  url,
  words,
}: {
  now: Date;
  url: string;
  /** Null when it didn't answer. */
  words: string | null;
}): Promise<void> {
  const kept = await prisma.lawText.findUnique({ where: { url } });

  if (words === null) {
    await prisma.lawText.upsert({
      create: { failures: 1, updatedAt: now, url },
      update: { failures: { increment: 1 }, updatedAt: now },
      where: { url },
    });

    return;
  }

  const read = { ...toRead(kept, { now, words }), updatedAt: now };

  await prisma.lawText.upsert({ create: { ...read, url }, update: read, where: { url } });
}

type PageState = Pick<LawText, "changedAt" | "failures" | "readAt" | "url">;

function wantsAPerson({
  now,
  page,
  text,
}: {
  now: Date;
  page: CitedPage;
  text: PageState;
}): boolean {
  const lastRead = text.readAt ?? new Date(page.readOn);

  return (
    text.failures >= FAILURES_BEFORE_ASKING &&
    now.getTime() - lastRead.getTime() > OPEN_BY_HAND_EVERY_DAYS * MS_PER_DAY
  );
}

/** Pages that say something else than when their card was checked, and those only a person can open. */
async function findWaiting(now: Date) {
  const pages = new Map(listCitedPages().map((page) => [page.url, page]));

  const texts = await prisma.lawText.findMany({
    // Every page of Admin counts these, and a law's words can be a book.
    omit: { changedWords: true, words: true },
    orderBy: [{ changedAt: "asc" }, { url: "asc" }],
    where: {
      OR: [{ changedAt: { not: null } }, { failures: { gte: FAILURES_BEFORE_ASKING } }],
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
  return { count: waiting.length, oldest: waiting[0]?.text.changedAt ?? null };
}

export type LawChange = {
  cards: { id: string; name: string }[];
  changedAt: Date | null;
  /** What it says now, to settle that and not something that came later. */
  hash: string | null;
  /** The lines that went, after a minus, and those that came, after a plus. Null: only a person can open it. */
  lines: string[] | null;
  name: string;
  readAt: Date | null;
  url: string;
};

/** Oldest first: what each page says now beside what it said, and the cards to check against it. */
export async function listLawChanges({ now }: { now: Date }) {
  const staff = await getStaffSessionUser();

  if (staff.status !== "ready") {
    return staff;
  }

  const waiting = await findWaiting(now);

  const said = await prisma.lawText.findMany({
    select: { changedWords: true, url: true, words: true },
    where: { changedAt: { not: null }, url: { in: waiting.map(({ page }) => page.url) } },
  });

  const saidAt = new Map(said.map((text) => [text.url, text]));

  const changes = waiting.map(({ page, text }): LawChange => {
    const { changedWords = null, words = null } = saidAt.get(page.url) ?? {};

    return {
      cards: page.cards.map(({ id, name }) => ({ id, name: name.en })),
      changedAt: text.changedAt,
      hash: changedWords && hashText(changedWords),
      lines: changedWords
        ? (summarizeTextChange({ current: changedWords, previous: words })?.split("\n") ?? [])
        : null,
      name: page.name,
      readAt: text.readAt,
      url: page.url,
    };
  });

  return { changes, status: "ready" as const };
}

/** Somebody on our staff read the page, and the cards say what it asks today. */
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

  const text = await prisma.lawText.findUnique({ where: { url } });
  const { changedWords = null } = text ?? {};

  // It changed again after they opened it, so what they read isn't what it says.
  if (!text || (changedWords && hashText(changedWords)) !== hash) {
    return { status: "changedAgain" as const };
  }

  const { count } = await prisma.lawText.updateMany({
    data: {
      changedAt: null,
      changedWords: null,
      failures: 0,
      readAt: now,
      ...(changedWords && { textHash: hash, words: changedWords }),
    },
    where: { changedWords, url },
  });

  return { status: count > 0 ? ("settled" as const) : ("changedAgain" as const) };
}
