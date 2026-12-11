import "server-only";
import { safeAsync } from "@zoonk/utils/error";
import { normalizeContentType } from "@zoonk/utils/upload";
import { type Response, fetch } from "undici";
import { fetchCompletingChain, isMissingIssuerError } from "./_utils/issuer-certificates";
import { isPublicUrl, publicAgentFor } from "./_utils/public-url";
import { PARTIAL_CONTENT_STATUS, readDocumentBody } from "./_utils/read-document-body";
import { MAX_SOURCE_UPLOAD_BYTES } from "./source-contract";

// Leave room in the workflow invocation for parsing and storing the document.
const DOCUMENT_DEADLINE_MS = 120_000;
const MAX_REDIRECTS = 5;
const RETRYABLE_CLIENT_STATUSES = new Set(["408", "425", "429"]);
const REDIRECT_STATUSES = new Set(["301", "302", "303", "307", "308"]);
const USER_AGENT = "Mozilla/5.0 (compatible; ZoonkBot/1.0; +https://www.zoonk.com)";

export class PermanentDocumentError extends Error {
  override name = "PermanentDocumentError";
}

export type FetchedDocument = {
  bytes: Uint8Array;
  /** The charset the response declares, which outranks one the page declares itself. */
  charset: string | null;
  contentType: string;
  url: string;
};

const CHARSET = /charset\s*=\s*["']?(?<charset>[\w.:-]+)/iu;

export function toSourceUrl(value: string): string | null {
  if (!URL.canParse(value)) {
    return null;
  }

  const url = new URL(value);

  if (!isPublicUrl(url)) {
    return null;
  }

  url.hash = "";

  return url.toString();
}

/** Retry only a missing intermediate certificate; chain validation must still reach a trusted root. */
async function requestPage({
  headers: extraHeaders,
  signal,
  url,
}: {
  headers?: Record<string, string>;
  signal: AbortSignal;
  url: string;
}): Promise<Response> {
  const headers = { ...extraHeaders, "user-agent": USER_AGENT };

  const { data: response, error } = await safeAsync(() =>
    fetch(url, { dispatcher: publicAgentFor(url), headers, redirect: "manual", signal }),
  );

  if (!error) {
    return response;
  }

  if (!isMissingIssuerError(error)) {
    throw error;
  }

  return fetchCompletingChain({ headers, signal, url });
}

/** Validate each redirect so a public page cannot send a request to a private address. */
async function fetchPublicUrl({
  redirects,
  signal,
  url,
}: {
  redirects: number;
  signal: AbortSignal;
  url: string;
}) {
  const sourceUrl = toSourceUrl(url);

  if (!sourceUrl) {
    throw new PermanentDocumentError(`Refusing to fetch a non-public address: ${url}`);
  }

  const response = await requestPage({ signal, url: sourceUrl });
  const location = response.headers.get("location");

  if (REDIRECT_STATUSES.has(String(response.status)) && location) {
    // A redirect's body is never read; cancelling it frees the connection now, not at the timeout.
    await response.body?.cancel();

    if (redirects >= MAX_REDIRECTS) {
      throw new PermanentDocumentError(`Too many redirects fetching ${sourceUrl}`);
    }

    return fetchPublicUrl({
      redirects: redirects + 1,
      signal,
      url: new URL(location, sourceUrl).toString(),
    });
  }

  return { response, url: sourceUrl };
}

/** Throws on failed HTTP status so the workflow step can retry. */
export async function fetchDocument(url: string): Promise<FetchedDocument> {
  const signal = AbortSignal.timeout(DOCUMENT_DEADLINE_MS);
  const fetched = await fetchPublicUrl({ redirects: 0, signal, url });

  if (!fetched.response.ok || fetched.response.status === PARTIAL_CONTENT_STATUS) {
    await fetched.response.body?.cancel();
    const status = fetched.response.status;

    const Failure =
      String(status).startsWith("4") && !RETRYABLE_CLIENT_STATUSES.has(String(status))
        ? PermanentDocumentError
        : Error;

    throw new Failure(`Fetching ${fetched.url} failed with status ${status}`);
  }

  const contentType = fetched.response.headers.get("content-type") ?? "";

  return {
    bytes: await readDocumentBody({
      maxBytes: MAX_SOURCE_UPLOAD_BYTES,
      requestRemainder: (headers) => requestPage({ headers, signal, url: fetched.url }),
      response: fetched.response,
    }),
    charset: CHARSET.exec(contentType)?.groups?.charset ?? null,
    contentType: normalizeContentType(contentType),
    url: fetched.url,
  };
}
