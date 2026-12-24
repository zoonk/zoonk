import "server-only";
import { safeAsync } from "@zoonk/utils/error";
import { type Response, fetch } from "undici";
import { documentType } from "./_utils/document-type";
import { fetchCompletingChain, isMissingIssuerError } from "./_utils/issuer-certificates";
import { isPublicUrl, publicAgentFor } from "./_utils/public-url";
import { readDocumentBody } from "./_utils/read-document-body";
import { MAX_SOURCE_UPLOAD_BYTES } from "./source-limits";

// Leave room in the workflow invocation for parsing and storing the document.
const DOCUMENT_DEADLINE_MS = 120_000;
const MAX_REDIRECTS = 5;
const RETRYABLE_CLIENT_STATUSES = new Set(["408", "425", "429"]);
const REDIRECT_STATUSES = new Set(["301", "302", "303", "307", "308"]);
const USER_AGENT = "Mozilla/5.0 (compatible; ZoonkBot/1.0; +https://www.zoonk.com)";
/** What we parse: a site that negotiates sends an open request Markdown, which we can't read or follow. */
const ACCEPT = "text/html,application/xhtml+xml;q=0.9,*/*;q=0.8";

export class PermanentDocumentError extends Error {
  override name = "PermanentDocumentError";
}

/** The status a server answered instead of the document. */
export function readFailedStatus(error: Error): number | null {
  return typeof error.cause === "number" ? error.cause : null;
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
  const headers = { ...extraHeaders, accept: ACCEPT, "user-agent": USER_AGENT };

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
  allowRedirect,
  signal,
  url,
}: {
  redirects: number;
  allowRedirect?: (target: URL) => boolean;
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

    const target = new URL(location, sourceUrl);

    if (allowRedirect && !allowRedirect(target)) {
      throw new PermanentDocumentError("Refused a redirect outside the verified website");
    }

    return fetchPublicUrl({
      allowRedirect,
      redirects: redirects + 1,
      signal,
      url: target.toString(),
    });
  }

  return { response, url: sourceUrl };
}

/** HTTPS first, as browsers do: some sites drop plain HTTP. A site that can't connect over HTTPS keeps its address. */
async function fetchSecureFirst({ signal, url }: { signal: AbortSignal; url: string }) {
  const secure = new URL(url);

  if (secure.protocol !== "http:") {
    return fetchPublicUrl({ redirects: 0, signal, url });
  }

  secure.protocol = "https:";

  const { data, error } = await safeAsync(() =>
    fetchPublicUrl({ redirects: 0, signal, url: secure.toString() }),
  );

  if (error instanceof PermanentDocumentError) {
    throw error;
  }

  return error ? fetchPublicUrl({ redirects: 0, signal, url }) : data;
}

const ACCEPTED = 202;

/** A site that asks whether we're a person answers as if all went well, with a puzzle or nothing in the page's place. */
function isChallenge({ headers, status }: Response): boolean {
  return (
    status === ACCEPTED ||
    headers.has("x-amzn-waf-action") ||
    headers.get("cf-mitigated") === "challenge"
  );
}

/**
 * Throws on failed HTTP status so the workflow step can retry. A read someone watches passes a
 * shorter `deadlineMs`.
 */
export async function fetchDocument(
  url: string,
  {
    deadlineMs = DOCUMENT_DEADLINE_MS,
    maxBytes = MAX_SOURCE_UPLOAD_BYTES,
    allowRedirect,
  }: { deadlineMs?: number; maxBytes?: number; allowRedirect?: (target: URL) => boolean } = {},
): Promise<FetchedDocument> {
  const signal = AbortSignal.timeout(deadlineMs);

  const fetched = allowRedirect
    ? await fetchPublicUrl({ allowRedirect, redirects: 0, signal, url })
    : await fetchSecureFirst({ signal, url });

  if (isChallenge(fetched.response)) {
    await fetched.response.body?.cancel();

    throw new PermanentDocumentError(`${fetched.url} only answers to a person`, {
      cause: fetched.response.status,
    });
  }

  if (!fetched.response.ok) {
    await fetched.response.body?.cancel();
    const status = fetched.response.status;

    const Failure =
      String(status).startsWith("4") && !RETRYABLE_CLIENT_STATUSES.has(String(status))
        ? PermanentDocumentError
        : Error;

    throw new Failure(`Fetching ${fetched.url} failed with status ${status}`, { cause: status });
  }

  const contentType = fetched.response.headers.get("content-type") ?? "";

  const bytes = await readDocumentBody({
    maxBytes,
    requestRemainder: (headers) => requestPage({ headers, signal, url: fetched.url }),
    response: fetched.response,
  });

  return {
    bytes,
    charset: CHARSET.exec(contentType)?.groups?.charset ?? null,
    contentType: documentType({ bytes, contentType }),
    url: fetched.url,
  };
}
