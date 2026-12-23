import { safeAsync } from "@zoonk/utils/error";
import { requirements } from "../src/requirements/requirements";

const HTTP_OK = 200;
const REQUEST_TIMEOUT_MS = 60_000;

/** A CELEX number writes an act’s own number with at least this many digits. */
const CELEX_DIGITS = 4;

/** Several governments refuse a client that doesn't look like a browser. */
const BROWSER =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36";

const EUR_LEX =
  /^https:\/\/eur-lex\.europa\.eu\/eli\/(?<type>dir|reg)\/(?<year>\d{4})\/(?<number>\d+)\/(?<version>oj|\d{4}-\d{2}-\d{2})$/u;

/**
 * EUR-Lex answers scripts with a challenge, whatever the address. The Publications Office's open
 * service holds the same texts under their CELEX number and says when one doesn't exist.
 */
function getCheckedAddress(url: string): string {
  const { number = "", type, version = "", year } = EUR_LEX.exec(url)?.groups ?? {};

  if (!type) {
    return url;
  }

  const act = `${year}${type === "reg" ? "R" : "L"}${number.padStart(CELEX_DIGITS, "0")}`;
  const celex = version === "oj" ? `3${act}` : `0${act}-${version.replaceAll("-", "")}`;

  return `https://publications.europa.eu/resource/celex/${celex}`;
}

async function openPage(url: string) {
  const { data: response, error } = await safeAsync(() =>
    fetch(getCheckedAddress(url), {
      headers: { "user-agent": BROWSER },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    }),
  );

  await response?.body?.cancel();

  return {
    answered: response?.status === HTTP_OK,
    status: error?.message ?? response?.status,
    url,
  };
}

const urls = new Set(requirements.flatMap(({ texts }) => texts.map(({ url }) => url)));
const pages = await Promise.all([...urls].map((url) => openPage(url)));

for (const { status, url } of pages) {
  process.stdout.write(`${status} ${url}\n`);
}

process.exitCode = pages.every(({ answered }) => answered) ? 0 : 1;
