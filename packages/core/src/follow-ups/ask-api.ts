import "server-only";
import { getApiDeploymentHeaders } from "@zoonk/utils/api-deployment";
import { API_URL } from "@zoonk/utils/url";
import { FOLLOW_UP_SECRET_HEADER } from "./follow-up-contract";

/**
 * Asks the API for what only it does, such as a workflow or anything that needs Stripe, with the
 * secret our apps share. Throws when it can't answer.
 */
export async function askApi({
  cookie,
  input,
  path,
  timeoutMs,
}: {
  /** Of the person who asked, for what the API does only as them. */
  cookie?: string;
  input: unknown;
  path:
    | "brand-pages/start"
    | "company-billing"
    | "company-look"
    | "drawn-lessons"
    | "follow-ups"
    | "live-call-deadline"
    | "mind-map-run"
    | "outline-run"
    | "page-requests";
  timeoutMs?: number;
}): Promise<unknown> {
  const secret = process.env.APP_FOLLOW_UP_SECRET;

  if (!secret) {
    throw new Error(`APP_FOLLOW_UP_SECRET is missing, so the API can't be asked for ${path}`);
  }

  const response = await fetch(`${API_URL}/internal/${path}`, {
    body: JSON.stringify(input),
    cache: "no-store",
    headers: {
      ...(await getApiDeploymentHeaders()),
      "Content-Type": "application/json",
      ...(cookie && { Cookie: cookie, Origin: new URL(API_URL).origin }),
      [FOLLOW_UP_SECRET_HEADER]: secret,
    },
    method: "POST",
    signal: timeoutMs === undefined ? undefined : AbortSignal.timeout(timeoutMs),
  });

  if (!response.ok) {
    await response.body?.cancel();
    throw new Error(`The API answered ${response.status} for ${path}`);
  }

  return response.json();
}
