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
/** Less than this is a page only its scripts draw. */
const MIN_CHARACTERS = 120;

/** What stands in a page's place when a site wants a person, however well its answer looks. */
const ASKS_FOR_A_PERSON =
  /verif(?:y|ying) (?:that )?you(?:['’]re| are) (?:not a robot|(?:a )?human)|not a robot|checking your browser|enable javascript and cookies|javascript is (?:disabled|required)|unusual traffic|incapsula incident|request (?:unsuccessful|blocked)|access denied|captcha/iu;

/** A law may speak of any of those words. A page this short that does is no law. */
const LONGEST_REFUSAL = 3000;

function isRefusal(words: string): boolean {
  return words.length <= LONGEST_REFUSAL && ASKS_FOR_A_PERSON.test(words);
}

const FILE_LINK = /href="(?<file>[^"]+\.(?:docx?|pdf|pptx?))(?:[?#][^"]*)?"/giu;

/** The files a page links to, by address: a policy replaced by a newer one changes nothing else on it. */
function listFiles(html: string): string[] {
  return [...new Set([...html.matchAll(FILE_LINK)].flatMap(({ groups }) => groups?.file ?? []))];
}

function toContent({ bytes, charset, contentType }: FetchedDocument) {
  if (contentType !== HTML) {
    return { document: { bytes, charset, contentType }, files: [] };
  }

  const html = toArticleHtml(decodePage({ bytes, charset, isHtml: true }));

  return {
    document: { bytes: new TextEncoder().encode(html), charset: "utf8", contentType },
    files: listFiles(html),
  };
}

async function readWords(url: string, minCharacters: number): Promise<string | null> {
  const { data: words, error } = await safeAsync(async () => {
    const document = await fetchDocument(url, { deadlineMs: DEADLINE_MS });
    const content = toContent(document);
    const { text } = await parseDocument({ ...content.document, topic: "regulation" });
    return [text?.trim() ?? "", ...content.files].join("\n");
  });

  // Several governments refuse scripts. Staff are asked to open the page once that lasts.
  if (error) {
    logWarning("An official page couldn't be read", `${url}: ${error.message}`);
  }

  return words && words.length >= minCharacters && !isRefusal(words) ? words : null;
}

/** What an official page says today, or null when it didn't answer or wants a person. */
export async function readLawPage(url: string): Promise<string | null> {
  const history = getActHistoryAddress(url);
  return history ? readWords(history, 1) : readWords(url, MIN_CHARACTERS);
}
