import "server-only";
import { SITE_REQUEST_HEADERS } from "@zoonk/core/brands/sites/request";
import { getApiDeploymentHeaders } from "@zoonk/utils/api-deployment";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { reportFailure } from "@zoonk/utils/logger";
import { API_URL } from "@zoonk/utils/url";
import { headers } from "next/headers";

/** On a company's site, the proxy's signed word on whose site it is, which the API scopes the learner by. */
function siteOf(request: Headers): Record<string, string> {
  return Object.fromEntries(
    SITE_REQUEST_HEADERS.flatMap((name) => {
      const value = request.get(name);
      return value === null ? [] : [[name, value]];
    }),
  );
}

const API_ORIGIN = new URL(API_URL).origin;

export type LearnerApiResponse =
  | { json: unknown; ok: true; status: number }
  | { json: unknown; ok: false; status: number | null };

/**
 * Forwards the learner's cookie and browser, so the API acts as them and counts the work as web.
 * Refusals aren't logged here: screens answer the expected ones, and the API reports its own
 * failures and the input it refuses.
 */
export async function postAsLearner({
  body,
  locale,
  path,
}: {
  body?: unknown;
  locale?: SupportedLocale;
  path: string;
}): Promise<LearnerApiResponse> {
  const requestHeaders = await headers();

  try {
    const response = await fetch(`${API_URL}${path}`, {
      body: body === undefined ? undefined : JSON.stringify(body),
      headers: {
        ...(await getApiDeploymentHeaders()),
        ...siteOf(requestHeaders),
        // What the API writes for the learner, such as profile statements, is in this language.
        ...(locale && { "Accept-Language": locale }),
        "Content-Type": "application/json",
        Cookie: requestHeaders.get("cookie") ?? "",
        Origin: API_ORIGIN,
        "User-Agent": requestHeaders.get("user-agent") ?? "",
      },
      method: "POST",
    });

    // oxlint-disable-next-line zoonk/no-silent-catch -- An answer without a JSON body is read by its status alone.
    const json: unknown = await response.json().catch(() => null);

    return response.ok
      ? { json, ok: true, status: response.status }
      : { json, ok: false, status: response.status };
  } catch (error) {
    reportFailure("Couldn't reach the API for a learner", { error });
    return { json: null, ok: false, status: null };
  }
}
