import { type PageTags } from "../../../library/products/page-tags";
import { isSamePage, toPath } from "../../../library/products/site-addresses";

/** A page about jobs is words and markup; a bigger answer is something else. */
export const MAX_JOBS_PAGE_BYTES = 5_000_000;

/** Services companies publish their jobs on, each posting under the company's own name. */
const JOB_BOARDS = [
  "ashbyhq.com",
  "bamboohr.com",
  "greenhouse.io",
  "lever.co",
  "myworkdayjobs.com",
  "personio.com",
  "personio.de",
  "recruitee.com",
  "smartrecruiters.com",
  "teamtailor.com",
  "workable.com",
] as const;

const JOB_WORD =
  /(?:^|[/_.-])(?:career|careers|job|jobs|opening|openings|position|positions|vacancies|vaga|vagas|empleo|empleos|stellen|emplois?|join-us)(?:$|[/_.-])/iu;

/** A page that lists or explains jobs, or takes an application, is never one job. */
const NOT_A_JOB =
  /\/(?:apply|application|benefits|culture|departments?|faq|life|locations?|privacy|teams?|search)\/?$/iu;

export function isJobBoard(url: string): boolean {
  const { hostname } = new URL(url);
  return JOB_BOARDS.some((board) => hostname === board || hostname.endsWith(`.${board}`));
}

function countSegments(url: string): number {
  return toPath(url).split("/").filter(Boolean).length;
}

/**
 * A jobs page's links that may each be one job: deeper pages of the same place, or of a job board.
 * What each really is comes from reading it.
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
  const home = new URL(jobsUrl);

  const candidates = links.filter((url) => {
    const sameSite = new URL(url).hostname === home.hostname;
    const path = toPath(url);

    return (
      new URL(url).protocol === "https:" &&
      !isSamePage(url, jobsUrl) &&
      !NOT_A_JOB.test(path) &&
      (isJobBoard(url)
        ? countSegments(url) > 1
        : sameSite &&
          countSegments(url) > countSegments(jobsUrl) &&
          (JOB_WORD.test(path) || path.startsWith(toPath(jobsUrl))))
    );
  });

  return candidates
    .filter((url, index) => candidates.findIndex((other) => isSamePage(other, url)) === index)
    .slice(0, limit);
}
