import "server-only";
import { safeAsync } from "@zoonk/utils/error";
import { logWarning } from "@zoonk/utils/logger";

const CREST_LIMIT_MS = 5000;

/** Nothing is fetched while printing, so the crest goes in whole. A paper without it still prints. */
export async function readCrest(url: string | null): Promise<string | undefined> {
  if (!url) {
    return undefined;
  }

  const { data, error } = await safeAsync(async () => {
    const response = await fetch(url, { signal: AbortSignal.timeout(CREST_LIMIT_MS) });
    const type = response.headers.get("content-type") ?? "";
    const bytes = Buffer.from(await response.arrayBuffer());

    return response.ok && type.startsWith("image/")
      ? `data:${type};base64,${bytes.toString("base64")}`
      : undefined;
  });

  if (error) {
    logWarning("A school's papers print without its crest", { error });
  }

  return data ?? undefined;
}
