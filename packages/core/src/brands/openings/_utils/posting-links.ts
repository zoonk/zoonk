import { type PageTags } from "../../../library/products/page-tags";
import { toRegistrableDomain } from "../../../library/products/registrable-domain";
import { toHost, toPath } from "../../../library/products/site-addresses";

/** A page about jobs is words and markup; a bigger answer is something else. */
export const MAX_JOBS_PAGE_BYTES = 5_000_000;

/** A page with more links than this isn't a company's list of jobs. */
const MAX_LINKS = 5000;

/** Services companies publish their jobs on, each at an address of its own (`acme.board.com`). */
const HOST_BOARDS = [
  "bamboohr.com",
  "myworkdayjobs.com",
  "personio.com",
  "personio.de",
  "recruitee.com",
  "teamtailor.com",
] as const;

/** The same, each company under its name in the path (`board.com/acme`). */
const PATH_BOARDS = [
  "ashbyhq.com",
  "greenhouse.io",
  "lever.co",
  "smartrecruiters.com",
  "workable.com",
] as const;

const JOB_WORD =
  /(?:^|[/_.-])(?:career|careers|job|jobs|opening|openings|position|positions|vacancies|vaga|vagas|empleo|empleos|stellen|emplois?|join-us)(?:$|[/_.-])/iu;

/** A page that lists or explains jobs, or takes an application, is never one job. */
const NOT_A_JOB =
  /\/(?:apply|application|benefits|culture|departments?|faq|life|locations?|privacy|teams?|search)\/?$/iu;

function isOn(url: string, domains: readonly string[]): boolean {
  const { hostname } = new URL(url);
  return domains.some((domain) => hostname.endsWith(`.${domain}`));
}

function toSegments(url: string): string[] {
  return toPath(url).split("/").filter(Boolean);
}

/** The company's own part of a job board; null for an address that isn't one company's. */
function readBoard(url: string): string | null {
  if (isOn(url, HOST_BOARDS)) {
    return toHost(url);
  }

  const [company] = toSegments(url);
  return isOn(url, PATH_BOARDS) && company ? `${toHost(url)}/${company}` : null;
}

/** An address a company's own page may send a reader to: its website, or a job board. */
export function isCompanyJobsAddress({ domain, url }: { domain: string; url: string }): boolean {
  return (
    new URL(url).protocol === "https:" &&
    (toRegistrableDomain(url) === domain || readBoard(url) !== null)
  );
}

function isPosting({ home, url }: { home: string; url: string }): boolean {
  const path = toPath(url);

  if (new URL(url).protocol !== "https:" || NOT_A_JOB.test(path)) {
    return false;
  }

  const board = readBoard(url);
  const homeBoard = readBoard(home);

  // On a board only the same company's jobs count; the company's own page vouches for what it links.
  if (board) {
    const root = isOn(url, HOST_BOARDS) ? 0 : 1;
    return toSegments(url).length > root && (homeBoard === null || homeBoard === board);
  }

  return (
    toHost(url) === toHost(home) &&
    toSegments(url).length > toSegments(home).length &&
    (JOB_WORD.test(path) || path.startsWith(`${toPath(home)}/`))
  );
}

/** Each page once, whatever its query. */
function listOnce({ limit, urls }: { limit: number; urls: readonly string[] }): string[] {
  const byPage = new Map<string, string>();

  for (const url of urls) {
    const page = `${toHost(url)}${toPath(url)}`;

    if (byPage.size < limit && !byPage.has(page)) {
      byPage.set(page, url);
    }
  }

  return [...byPage.values()];
}

/**
 * A jobs page's links that may each be one job: deeper pages of the same place, or of the job board
 * it sends people to. What each really is comes from reading it.
 */
export function findPostingLinks({
  jobsUrl,
  limit,
  links,
}: {
  jobsUrl: string;
  limit: number;
  links: PageTags["links"];
}): string[] {
  const urls = links.slice(0, MAX_LINKS).filter((url) => isPosting({ home: jobsUrl, url }));
  return listOnce({ limit, urls });
}

/** The job boards a company's own page links to, for one that lists no job itself. */
export function findBoardLinks({
  limit,
  links,
}: {
  limit: number;
  links: PageTags["links"];
}): string[] {
  const urls = links
    .slice(0, MAX_LINKS)
    .filter((url) => new URL(url).protocol === "https:" && readBoard(url) !== null);

  return listOnce({ limit, urls });
}
