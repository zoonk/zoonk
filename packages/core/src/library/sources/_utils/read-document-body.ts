import { safeAsync } from "@zoonk/utils/error";
import { type Response } from "undici";
import { readLimitedBody } from "./read-limited-body";

const INTERRUPTED = new Set(["ECONNRESET", "UND_ERR_BODY_TIMEOUT", "UND_ERR_SOCKET"]);
const STRONG_ETAG = /^"[^"]*"$/u;
const OK_STATUS = 200;
export const PARTIAL_CONTENT_STATUS = 206;

function wasInterrupted(error: Error): boolean {
  const cause: unknown = error.cause;
  return cause instanceof Error && "code" in cause && INTERRUPTED.has(String(cause.code));
}

export async function readDocumentBody({
  maxBytes,
  requestRemainder,
  response,
}: {
  maxBytes: number;
  requestRemainder: (headers: Record<string, string>) => Promise<Response>;
  response: Response;
}): Promise<Uint8Array> {
  const chunks: Uint8Array[] = [];
  const { data, error } = await safeAsync(() => readLimitedBody({ chunks, maxBytes, response }));

  if (!error) {
    return data;
  }

  const length = Number(response.headers.get("content-length"));
  const etag = response.headers.get("etag") ?? "";
  const offset = chunks.reduce((size, chunk) => size + chunk.byteLength, 0);

  if (
    !wasInterrupted(error) ||
    response.status !== OK_STATUS ||
    response.headers.has("content-encoding") ||
    !response.headers
      .get("accept-ranges")
      ?.split(",")
      .some((unit) => unit.trim() === "bytes") ||
    !STRONG_ETAG.test(etag) ||
    !Number.isSafeInteger(length) ||
    length > maxBytes ||
    offset <= 0 ||
    offset >= length
  ) {
    throw error;
  }

  // Repeating the whole fetch can hit the same connection cutoff. Read the missing bytes once.
  const remainder = await requestRemainder({
    "accept-encoding": "identity",
    "if-range": etag,
    range: `bytes=${offset}-`,
  });

  if (
    remainder.status !== PARTIAL_CONTENT_STATUS ||
    remainder.headers.get("etag") !== etag ||
    remainder.headers.has("content-encoding") ||
    remainder.headers.get("content-range") !== `bytes ${offset}-${length - 1}/${length}`
  ) {
    await remainder.body?.cancel();
    throw error;
  }

  const bytes = await readLimitedBody({ maxBytes: length - offset, response: remainder });

  if (bytes.byteLength !== length - offset) {
    throw error;
  }

  return Buffer.concat([...chunks, bytes]);
}
