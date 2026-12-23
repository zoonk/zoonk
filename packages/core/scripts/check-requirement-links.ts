import { safeAsync } from "@zoonk/utils/error";
import { requirements } from "../src/requirements/requirements";

const REQUEST_TIMEOUT_MS = 60_000;

/** Several governments refuse a client that doesn't look like a browser. */
const BROWSER =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36";

async function openPage(url: string) {
  const { data: response, error } = await safeAsync(() =>
    fetch(url, {
      headers: { "user-agent": BROWSER },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    }),
  );

  await response?.body?.cancel();

  return { answered: response?.ok === true, status: error?.message ?? response?.status, url };
}

const urls = new Set(requirements.flatMap(({ texts }) => texts.map(({ url }) => url)));
const pages = await Promise.all([...urls].map((url) => openPage(url)));

for (const { status, url } of pages) {
  process.stdout.write(`${status} ${url}\n`);
}

process.exitCode = pages.every(({ answered }) => answered) ? 0 : 1;
