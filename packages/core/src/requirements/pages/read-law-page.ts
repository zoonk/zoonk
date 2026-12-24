import "server-only";
import { safeAsync } from "@zoonk/utils/error";
import { logWarning } from "@zoonk/utils/logger";
import { toArticleHtml } from "../../library/sources/article-html";
import { decodePage } from "../../library/sources/decode-page";
import { type FetchedDocument, fetchDocument } from "../../library/sources/fetch-document";
import { parseDocument } from "../../library/sources/parse-document";
import { getActHistoryAddress } from "./eur-lex";

const DEADLINE_MS = 60_000;
const HTML = "text/html";
/** Less than this is a page only its scripts draw, or one that asks whether we're a person. */
const MIN_CHARACTERS = 120;

function toContent({ bytes, charset, contentType }: FetchedDocument) {
  return contentType === HTML
    ? {
        bytes: new TextEncoder().encode(
          toArticleHtml(decodePage({ bytes, charset, isHtml: true })),
        ),
        charset: "utf8",
        contentType,
      }
    : { bytes, charset, contentType };
}

async function readWords(url: string, minCharacters: number): Promise<string | null> {
  const { data: words, error } = await safeAsync(async () => {
    const document = await fetchDocument(url, { deadlineMs: DEADLINE_MS });
    const { text } = await parseDocument({ ...toContent(document), topic: "regulation" });
    return text?.trim() ?? "";
  });

  // Several governments refuse scripts. Staff are asked to open the page once that lasts.
  if (error) {
    logWarning("An official page couldn't be read", `${url}: ${error.message}`);
  }

  return words && words.length >= minCharacters ? words : null;
}

/** What an official page says today, or null when it didn't answer or wants a person. */
export async function readLawPage(url: string): Promise<string | null> {
  const history = getActHistoryAddress(url);
  return history ? readWords(history, 1) : readWords(url, MIN_CHARACTERS);
}
