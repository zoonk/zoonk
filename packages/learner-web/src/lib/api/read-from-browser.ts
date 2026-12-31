import { safeAsync } from "@zoonk/utils/error";
import { logWarning } from "@zoonk/utils/logger";
import { getFromBrowser } from "./browser-api";

type Schema<Body> = { safeParse: (body: unknown) => { data?: Body } };

/**
 * What the API answers, as its contract reads it; null for anything else. The contract's code loads
 * beside the request, so a page that may never ask doesn't carry it.
 */
export async function readFromBrowser<Body>(
  path: `/v1/${string}`,
  loadSchema: () => Promise<Schema<Body>>,
): Promise<Body | null> {
  const loading = safeAsync(loadSchema);
  const response = await getFromBrowser(path);

  if (!response?.ok) {
    return null;
  }

  const [{ data: body, error }, { data: schema, error: loadError }] = await Promise.all([
    safeAsync<unknown>(() => response.json()),
    loading,
  ]);

  if (error || loadError) {
    logWarning(`[readFromBrowser] Failed to read ${path}:`, error ?? loadError);
  }

  return schema?.safeParse(body).data ?? null;
}
