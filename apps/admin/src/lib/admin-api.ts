import "server-only";
import { getApiDeploymentHeaders } from "@zoonk/core/security/api-deployment";
import { safeAsync } from "@zoonk/utils/error";
import { API_URL } from "@zoonk/utils/url";

const API_ORIGIN = new URL(API_URL).origin;

/** The admin's own session token authorizes the call, so the API applies its usual admin checks. */
export async function postAdminApi({
  body,
  path,
  sessionToken,
}: {
  body: unknown;
  path: `/v1/${string}`;
  sessionToken: string;
}) {
  const { data: response, error } = await safeAsync(async () =>
    fetch(`${API_URL}${path}`, {
      body: JSON.stringify(body),
      cache: "no-store",
      headers: {
        ...(await getApiDeploymentHeaders()),
        Authorization: `Bearer ${sessionToken}`,
        "Content-Type": "application/json",
        Origin: API_ORIGIN,
      },
      method: "POST",
    }),
  );

  if (error || !response) {
    return { data: null, ok: false as const, status: null };
  }

  const { data } = await safeAsync(() => response.json() as Promise<unknown>);

  return response.ok
    ? { data, ok: true as const, status: response.status }
    : { data, ok: false as const, status: response.status };
}
