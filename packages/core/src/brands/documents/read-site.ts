import "server-only";
import { toRegistrableDomain } from "../../library/products/registrable-domain";
import {
  type DocumentPage,
  type PageProblem,
  hasOwnMarkdown,
  readDocumentPage,
} from "./_utils/document-page";
import { isAllowed } from "./_utils/robots";
import { isLinkedPageOf, isPageOf, toAddressKey } from "./_utils/site-addresses";
import { withoutTranslations } from "./_utils/translations";
import { type ReadingOutcome } from "./document-reading";
import { listSitePages } from "./list-site-pages";

const PAGES_AT_ONCE = 6;
/** Refused this often with nothing read, the site is keeping us out. */
const MAX_REFUSED = 18;
const MAX_ADDRESSES = 20_000;
/** Leaves the step running it time to finish before the platform ends it at 800 seconds. */
const READING_MS = 600_000;

type Results = {
  /** Addresses that no longer exist, by their keys. */
  gone: string[];
  problems: PageProblem[];
  read: number;
  /** Each page read, under the address it ended at. */
  readKeys: Set<string>;
  /** Addresses that now lead to another page, by their keys. */
  redirected: { from: string; to: string }[];
};

/** What a reading that brought nothing says went wrong: the reason most of its pages gave. */
type Reading = {
  addresses: number;
  base: string;
  known: readonly string[];
  listed: readonly string[];
};

/**
 * The redirects that replaced a page. A site can send several pages to one for a day, such as while
 * it's repaired, so those count only when that one is a page the site lists or had before.
 */
function findMovedKeys(
  redirected: Results["redirected"],
  { base, known, listed }: Pick<Reading, "base" | "known" | "listed">,
): string[] {
  const pages = new Set([...known, ...listed].map((url) => toAddressKey(url)));
  pages.delete(toAddressKey(base));

  return [...Map.groupBy(redirected, ({ to }) => to)].flatMap(([to, moves]) =>
    pages.has(to) || moves.length === 1 ? moves.map(({ from }) => from) : [],
  );
}

function toOutcome(results: Results, { addresses, base, known, listed }: Reading): ReadingOutcome {
  const { gone, problems, read, readKeys, redirected } = results;

  if (read > 0) {
    const missing = problems.filter((problem) => problem === "empty" || problem === "notFound");
    const repeated = read - readKeys.size;
    const goneKeys = new Set([...gone, ...findMovedKeys(redirected, { base, known, listed })]);

    return {
      found: addresses - missing.length - repeated,
      gone: known.filter((url) => goneKeys.has(toAddressKey(url))),
      status: "read",
    };
  }

  if (problems.includes("blocked")) {
    return { problem: "blocked", status: "failed" };
  }

  return { problem: problems.includes("empty") ? "empty" : "notFound", status: "failed" };
}

/**
 * Reads a site or its section, following its map and its links up to the page limit. `savePages`
 * gets each few pages as they arrive, so what's read shows while the rest is read. `known` are the
 * addresses an earlier reading kept: one that answers no more is gone, and one that only failed to
 * answer this time isn't.
 */
export async function readSite({
  address,
  known,
  language,
  maxPages,
  now = Date.now,
  ownDomain = null,
  savePages,
}: {
  address: string;
  known: readonly string[];
  /** The company's own: a page's translations are left out. */
  language: string;
  maxPages: number;
  now?: () => number;
  /** Where the site has to stay, when it's the company's own. */
  ownDomain?: string | null;
  /** What it saved: nothing once another reading took over, so this one stops. */
  savePages: (pages: DocumentPage[]) => Promise<readonly string[]>;
}): Promise<ReadingOutcome> {
  const endsAt = now() + READING_MS;
  const { base, rules, urls } = await listSitePages(address);

  if (ownDomain !== null && toRegistrableDomain(base) !== ownDomain) {
    return { problem: "notFound", status: "failed" };
  }

  const [, second = base] = urls;
  const isMarkdownSite = await hasOwnMarkdown(second);
  const seen = new Set<string>();
  const asked: string[] = [];
  let waiting: string[] = [];

  const results: Results = {
    gone: known.flatMap((url) => (isPageOf({ base, url }) ? [] : toAddressKey(url))),
    problems: [],
    read: 0,
    readKeys: new Set(),
    redirected: [],
  };

  const enqueue = (found: readonly string[]) => {
    const added = found.filter((url) => {
      const key = toAddressKey(url);
      const isNew = !seen.has(key) && seen.size < MAX_ADDRESSES;

      if (isNew) {
        seen.add(key);
      }

      return isNew;
    });

    if (added.length > 0) {
      const all = [...waiting, ...added];
      waiting = withoutTranslations({ addresses: all, among: [...asked, ...all], base, language });
    }
  };

  enqueue([...urls, ...known.filter((url) => isPageOf({ base, url }))]);

  while (waiting.length > 0 && results.read < maxPages && now() < endsAt) {
    const batch = waiting.slice(0, PAGES_AT_ONCE);
    waiting = waiting.slice(PAGES_AT_ONCE);
    asked.push(...batch);

    // oxlint-disable-next-line no-await-in-loop -- A few pages at a time, so we never crowd a site.
    const reads = await Promise.all(
      batch.map((url) => readDocumentPage({ base, isMarkdownSite, url })),
    );

    const pages = reads.flatMap((read) => (read.status === "read" ? read.page : []));

    // oxlint-disable-next-line no-await-in-loop -- Saved before the next pages take its memory.
    const saved = await savePages(pages);

    if (pages.length > 0 && saved.length === 0) {
      break;
    }

    results.read += pages.length;

    reads.forEach((read, position) => {
      const from = toAddressKey(batch[position] ?? "");

      if (read.status === "read") {
        const to = toAddressKey(read.page.url);
        results.readKeys.add(to);

        if (from !== to) {
          results.redirected.push({ from, to });
        }

        return;
      }

      results.problems.push(read.status);

      if (read.status === "notFound") {
        results.gone.push(from);
      }
    });

    enqueue(
      reads
        .flatMap((read) => read.links)
        .filter((url) => isLinkedPageOf({ base, url }) && isAllowed({ rules, url })),
    );

    if (results.read === 0 && results.problems.length >= MAX_REFUSED) {
      break;
    }
  }

  return toOutcome(results, {
    addresses: asked.length + waiting.length,
    base,
    known,
    listed: urls,
  });
}
