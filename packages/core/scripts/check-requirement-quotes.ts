import { safeAsync } from "@zoonk/utils/error";
import { getActAddress } from "../src/requirements/pages/eur-lex";
import { readLawPage } from "../src/requirements/pages/read-law-page";
import { lawCards } from "../src/requirements/requirements";

/** All at once, governments drop most of the connections. */
const PAGES_AT_ONCE = 8;

/** What a card leaves out of a quote. */
const GAP = " … ";

/** Pages and PDFs differ in their spaces, bullets, hyphens and marks, never in a law's letters and numbers. */
function toPlain(words: string): string {
  return words.normalize("NFKC").replaceAll(/[^\p{L}\p{N}]+/gu, "");
}

/** A page that names the wrong charset loses every accent, in a browser too. Its plain letters are still the law's. */
const LOST_LETTER = "\uFFFD";

function toComparable(page: string): (words: string) => string {
  return page.includes(LOST_LETTER)
    ? (words) => toPlain(words).replaceAll(/[^\p{ASCII}]/gu, "")
    : toPlain;
}

const TAG = /<[^>]*>/gu;

/** What's read again of a European act is the list of what changes it. A quote is in the act itself, in English. */
async function readText(url: string): Promise<string | null> {
  const act = getActAddress(url);

  if (!act) {
    return readLawPage(url);
  }

  const { data } = await safeAsync(async () => {
    const response = await fetch(act, {
      headers: { accept: "application/xhtml+xml, text/html;q=0.9", "accept-language": "eng" },
    });

    return response.ok ? response.text() : null;
  });

  return data?.replaceAll(TAG, " ") ?? null;
}

const texts = new Map(lawCards.flatMap((card) => card.texts.map((text) => [text.url, text])));
const quoted = [...texts.values()].filter(({ articles }) => articles);
const waiting = quoted.values();

async function checkText({ articles = {}, url }: (typeof quoted)[number]) {
  const page = await readText(url);

  if (page === null) {
    return { missing: [], note: "open it in a browser", url };
  }

  const read = toComparable(page);
  const plain = read(page);

  const missing = Object.entries(articles).flatMap(([article, words]) =>
    words.split(GAP).flatMap((part) => (plain.includes(read(part)) ? [] : [`${article}: ${part}`])),
  );

  return { missing, note: missing.length > 0 ? "words not on the page" : "ok", url };
}

const pages = (
  await Promise.all(
    Array.from({ length: PAGES_AT_ONCE }, () =>
      Array.fromAsync(waiting, async (text) => checkText(text)),
    ),
  )
).flat();

for (const { missing, note, url } of pages) {
  process.stdout.write([`${note} ${url}`, ...missing.map((part) => `  ${part}`), ""].join("\n"));
}

process.exitCode = pages.every(({ missing }) => missing.length === 0) ? 0 : 1;
