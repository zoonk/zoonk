import { BETTER_AUTH_BASE_PATH } from "./config";
import { NativeAuthResponseError } from "./errors";

function getRetryAfter(headers: Headers) {
  const value = headers.get("x-retry-after");

  if (!value) {
    return;
  }

  const seconds = Number(value);
  return Number.isInteger(seconds) && seconds >= 0 ? seconds : undefined;
}

/**
 * Goes through Better Auth's HTTP boundary so its origin hooks and IP rate limiter apply. Without a
 * body it's a GET. A refused or failed answer throws, so no caller mistakes an outage for no session.
 */
export async function sendNativeAuthRequest({
  body,
  handler,
  headers,
  path,
  query = {},
  requestURL,
}: {
  body?: unknown;
  handler: (request: Request) => Promise<Response>;
  headers: Headers;
  path: string;
  query?: Record<string, string>;
  requestURL: string;
}) {
  const url = new URL(requestURL);
  url.pathname = `${BETTER_AUTH_BASE_PATH}${path}`;
  url.search = new URLSearchParams(query).toString();

  const requestHeaders = new Headers(headers);
  requestHeaders.delete("content-length");

  if (body !== undefined) {
    requestHeaders.set("content-type", "application/json");
  }

  const response = await handler(
    new Request(url, {
      body: body === undefined ? undefined : JSON.stringify(body),
      headers: requestHeaders,
      method: body === undefined ? "GET" : "POST",
    }),
  );

  // oxlint-disable-next-line zoonk/no-silent-catch -- A body that isn't JSON is carried as null; the status decides the failure.
  const responseBody: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    throw new NativeAuthResponseError({
      body: responseBody,
      retryAfter: getRetryAfter(response.headers),
      statusCode: response.status,
    });
  }

  return { body: responseBody, headers: response.headers };
}

export async function callNativeAuthHandler(request: {
  body: unknown;
  handler: (request: Request) => Promise<Response>;
  headers: Headers;
  path: string;
  requestURL: string;
}) {
  const { body } = await sendNativeAuthRequest(request);
  return body;
}
