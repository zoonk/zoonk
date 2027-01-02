import "server-only";
import { getApiDeploymentHeaders } from "@zoonk/utils/api-deployment";
import { API_URL } from "@zoonk/utils/url";
import { FOLLOW_UP_SECRET_HEADER } from "./follow-up-contract";

type Asked = {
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
    | "page-requests"
    | "school-asks"
    | "school-billing"
    | "school-content"
    | "school-diaries"
    | "school-drafts"
    | "school-messages"
    | "school-papers"
    | "school-rounds"
    | "school-topics"
    | "school-writing";
  timeoutMs?: number;
};

/**
 * Asks the API for what only it does, such as a workflow or anything that needs Stripe, with the
 * secret our apps share. Throws when it can't answer.
 */
export async function askApi(asked: Asked): Promise<unknown> {
  const response = await askApiForFile(asked);
  return response.json();
}

/** The same for an answer that's a file, whose body the caller passes on. */
export async function askApiForFile({ cookie, input, path, timeoutMs }: Asked): Promise<Response> {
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

  return response;
}
