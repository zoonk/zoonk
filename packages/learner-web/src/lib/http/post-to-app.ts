import { safeAsync } from "@zoonk/utils/error";
import { logWarning } from "@zoonk/utils/logger";

/** A browser refuses more than 64 KB in requests that outlive their page. An ordinary one may still arrive. */
const MOST_KEPT_ALIVE = 60_000;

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
    const request = toRequest(body);
    const { size } = new Blob([typeof request.body === "string" ? request.body : ""]);
    const isKeptAlive = keepalive && size < MOST_KEPT_ALIVE;
    const response = await fetch(path, { ...request, keepalive: isKeptAlive });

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
