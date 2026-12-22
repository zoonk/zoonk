import { safeAsync } from "@zoonk/utils/error";
import { logWarning } from "@zoonk/utils/logger";

function toRequest(body: unknown): RequestInit {
  if (body instanceof FormData) {
    return { body, method: "POST" };
  }

  return {
    body: JSON.stringify(body),
    headers: { "Content-Type": "application/json" },
    method: "POST",
  };
}

/**
 * Null when the request didn't get through: offline, or a server error, which the route reports
 * itself. The screen shows it as unsent.
 */
export async function postToApp<Outcome>({
  body,
  keepalive,
  path,
}: {
  body: unknown;
  keepalive?: boolean;
  path: `/api/${string}`;
}): Promise<Outcome | null> {
  const { data, error } = await safeAsync(async () => {
    const response = await fetch(path, { ...toRequest(body), keepalive });

    if (!response.ok) {
      return null;
    }

    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The app's own route answers with this shape.
    return (await response.json()) as Outcome;
  });

  if (error) {
    logWarning(`[postToApp] ${path} didn't get through:`, error);
  }

  return data ?? null;
}
