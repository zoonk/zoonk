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

const texts = new Map(lawCards.flatMap((card) => card.texts.map((text) => [text.url, text])));
const quoted = [...texts.values()].filter(({ articles }) => articles);
const waiting = quoted.values();

async function checkText({ articles = {}, url }: (typeof quoted)[number]) {
  const page = await readLawPage(url);

  if (page === null) {
    return { missing: [], note: "open it in a browser", url };
  }

  const plain = toPlain(page);

  const missing = Object.entries(articles).flatMap(([article, words]) =>
    words
      .split(GAP)
      .flatMap((part) => (plain.includes(toPlain(part)) ? [] : [`${article}: ${part}`])),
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
