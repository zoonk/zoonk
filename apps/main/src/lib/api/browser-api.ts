"use client";

import { getBrowserApiUrl } from "@/lib/browser-api-url";
import { safeAsync } from "@zoonk/utils/error";
import { getWorkflowAuthHeaders } from "../workflow/auth-headers";

function toRequestBody({
  body,
  headers,
}: {
  body: unknown;
  headers: Record<string, string>;
}): Pick<RequestInit, "body" | "headers"> {
  if (body === undefined) {
    return { headers };
  }

  if (body instanceof FormData) {
    return { body, headers };
  }

  return {
    body: JSON.stringify(body),
    headers: { ...headers, "Content-Type": "application/json" },
  };
}

type BrowserWrite = {
  body?: unknown;
  /** The page's language, for answers whose labels and saved words are in it. */
  language?: string;
  path: `/v1/${string}`;
  signal?: AbortSignal;
};

/**
 * For writes any page can make, a lesson's included: a Server Action that expires tags would render
 * the page again under the learner. Null when the API couldn't be reached.
 */
export async function sendFromBrowser({
  body,
  keepalive = false,
  language,
  method,
  path,
  signal,
}: BrowserWrite & {
  /** For a save made as the page goes away: the request outlives the page. */
  keepalive?: boolean;
  method: "DELETE" | "PATCH" | "POST" | "PUT";
}): Promise<Response | null> {
  const { data: response } = await safeAsync(async () => {
    const auth = await getWorkflowAuthHeaders(signal);
    signal?.throwIfAborted();
    const headers = language ? { ...auth, "Accept-Language": language } : auth;

    return fetch(`${getBrowserApiUrl()}${path}`, {
      ...toRequestBody({ body, headers }),
      keepalive,
      method,
      signal,
    });
  });

  return response;
}

/**
 * For calls that take seconds: Next.js sends a page's Server Actions one at a time, so a slow one
 * would hold up the lesson's checks. Null when the API couldn't be reached.
 */
export function postFromBrowser(write: BrowserWrite): Promise<Response | null> {
  return sendFromBrowser({ ...write, method: "POST" });
}

/**
 * For screens that ask again every few seconds: a Server Action runs in a transition, which holds the
 * screen's other actions as pending. Null when the API couldn't be reached.
 */
export async function getFromBrowser(
  path: `/v1/${string}`,
  { language }: { language?: string } = {},
): Promise<Response | null> {
  const { data: response } = await safeAsync(async () => {
    const auth = await getWorkflowAuthHeaders();
    const headers = language ? { ...auth, "Accept-Language": language } : auth;
    return fetch(`${getBrowserApiUrl()}${path}`, { headers });
  });

  return response;
}
