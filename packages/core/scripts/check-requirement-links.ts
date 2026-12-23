import { safeAsync } from "@zoonk/utils/error";
import { requirements } from "../src/requirements/requirements";

const REQUEST_TIMEOUT_MS = 60_000;

/** Several governments refuse a client that doesn't look like a browser, and others one that claims to be. */
const USER_AGENTS = [
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36",
  "curl/8.7.1",
];

const OK = 200;
const ACCEPTED = 202;
const FORBIDDEN = 403;

/** What a site answers when it wants a person: the page may be there, and a script can't tell. */
const WANTS_A_PERSON: ReadonlySet<number | undefined> = new Set([ACCEPTED, FORBIDDEN]);

/** A CELEX number writes an act’s own number with at least this many digits. */
const CELEX_DIGITS = 4;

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

function getSite(url: string) {
  return new URL(url).hostname.replace(/^www\./u, "");
}

/** A site that sends scripts elsewhere, such as to a captcha, hasn't shown the page. */
async function requestPage(url: string, userAgent: string) {
  const { data: response, error } = await safeAsync(() =>
    fetch(url, {
      headers: { "user-agent": userAgent },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    }),
  );

  await response?.body?.cancel();

  const isAnotherSite = response?.redirected === true && getSite(response.url) !== getSite(url);

  return { error, status: isAnotherSite ? FORBIDDEN : response?.status };
}

async function openPage(url: string) {
  const checked = getCheckedAddress(url);

  const answers = await Promise.all(
    USER_AGENTS.map((userAgent) => requestPage(checked, userAgent)),
  );

  if (answers.some(({ status }) => status === OK)) {
    return { answered: true, status: String(OK), url };
  }

  if (answers.some(({ status }) => WANTS_A_PERSON.has(status))) {
    return { answered: true, status: "open it in a browser", url };
  }

  const [first] = answers;
  return { answered: false, status: first?.error?.message ?? first?.status, url };
}

const urls = new Set(requirements.flatMap(({ texts }) => texts.map(({ url }) => url)));
const pages = await Promise.all([...urls].map((url) => openPage(url)));

for (const { status, url } of pages) {
  process.stdout.write(`${status} ${url}\n`);
}

process.exitCode = pages.every(({ answered }) => answered) ? 0 : 1;
