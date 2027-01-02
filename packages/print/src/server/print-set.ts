import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { safeAsync } from "@zoonk/utils/error";
import { PDFDocument } from "pdf-lib";
import { type ReactNode } from "react";
import { numberOwnPagesRule } from "../page-rules";
import { withChromium } from "./chromium";
import { finishPdf } from "./finish-pdf";
import { PACKAGES } from "./packages-folder";
import { countPages } from "./pdf-tags";
import { getPrintFonts } from "./print-fonts";
import { toMarkup, toPrintPage } from "./print-page";

const PAGE_NAME = /data-page="(?<name>[^"]+)"/gu;
const PICTURE_ELSEWHERE = /<img[^>]+src="(?!data:)/u;

export type PrintItem = {
  /** One or more `PrintDocument`s that belong together, such as a test and its answer sheet. */
  content: ReactNode;
  /** Whose it is, to say which one is missing. */
  id: string;
};

async function readItem({ content, id }: PrintItem) {
  const { data, error } = await safeAsync(async () => {
    const markup = await toMarkup(content);

    if (PICTURE_ELSEWHERE.test(markup)) {
      throw new Error("A printed picture must be a data URL: nothing is fetched while printing.");
    }

    return markup;
  });

  return { error, id, markup: data };
}

async function readStyles(): Promise<string> {
  const [print, math] = await Promise.all([
    readFile(join(PACKAGES, "print/src/print.css"), "utf8"),
    readFile(join(PACKAGES, "ui/src/styles/math.css"), "utf8"),
  ]);

  return [print, math, getPrintFonts()].join("\n");
}

type Layout = { counts: number[]; pdf: PDFDocument };

async function layOut({
  names,
  toHtml,
}: {
  names: string[];
  toHtml: (counts: number[]) => Promise<string>;
}): Promise<Layout> {
  // A file, not `setContent`: only a page from the disk may load fonts from it.
  const folder = await mkdtemp(join(tmpdir(), "zoonk-print-"));
  const file = join(folder, "set.html");

  try {
    return await withChromium(async (printFile) => {
      const print = async (known: number[]): Promise<Layout> => {
        await writeFile(file, await toHtml(known));
        const printed = await printFile(pathToFileURL(file).href);
        const pdf = await PDFDocument.load(printed, { updateMetadata: false });
        const counts = countPages(pdf);

        if (counts.length !== names.length) {
          throw new Error(`Chromium printed ${counts.length} of ${names.length} documents.`);
        }

        return { counts, pdf };
      };

      const first = await print([]);

      // Only a layout says how many pages a document takes, and its footers need the number.
      return first.counts.every((count) => count === 1) ? first : print(first.counts);
    });
  } finally {
    await rm(folder, { force: true, recursive: true });
  }
}

/**
 * One PDF of many documents, in their order. An item that can't be drawn is left out and named in
 * `missing`, so a school gets the rest of its pile; anything else that fails throws.
 */
export async function printSet({
  items,
  lang,
  sides = 1,
  title,
}: {
  items: PrintItem[];
  lang: string;
  /** With 2, each document starts on a sheet of its own. */
  sides?: 1 | 2;
  title: string;
}): Promise<{ missing: { error: Error; id: string }[]; pdf: Uint8Array | null }> {
  const [styles, read] = await Promise.all([
    readStyles(),
    Promise.all(items.map((item) => readItem(item))),
  ]);

  const missing = read.flatMap(({ error, id }) => (error ? [{ error, id }] : []));
  const documents = read.map(({ markup }) => markup ?? "").join("");
  const names = [...documents.matchAll(PAGE_NAME)].flatMap((match) => match.groups?.name ?? []);

  if (new Set(names).size !== names.length) {
    throw new Error("Two documents in a set have the same id.");
  }

  if (names.length === 0) {
    return { missing, pdf: null };
  }

  const { counts, pdf } = await layOut({
    names,
    toHtml: (known) =>
      toPrintPage({
        documents,
        lang,
        numbering: names
          .map((name, index) => numberOwnPagesRule({ name, pages: known[index] ?? 1 }))
          .join("\n"),
        styles,
        title,
      }),
  });

  return { missing, pdf: await finishPdf({ counts, pdf, sides, title }) };
}
