import "server-only";
import { type BrandOpening, db } from "@zoonk/db";
import { type OpeningSection } from "@zoonk/db/enums";
import { isUuid } from "@zoonk/utils/uuid";
import { cacheTag } from "next/cache";
import { siteTag } from "../../cache/tags";
import { type BrandRefusal } from "../_utils/brand-actor";
import { getBrandReader } from "../_utils/brand-reader";
import { countPages, toListPage } from "../_utils/list-page";
import { type ListedPerson, countNamedPeople, listPeople } from "../people/_utils/people-page";
import { coursesTeaching, listTeachingCourses } from "./_utils/line-courses";
import { countLineLessons } from "./_utils/line-lessons";
import { toOwnSections } from "./_utils/line-rows";

export type CompanyJobDetail = Pick<
  BrandOpening,
  | "applyUrl"
  | "closesOn"
  | "employment"
  | "id"
  | "language"
  | "pay"
  | "payCurrency"
  | "payMax"
  | "payMin"
  | "payPeriod"
  | "place"
  | "slug"
  | "team"
  | "title"
  | "workMode"
> & {
  isOpen: boolean;
  /** What teaches each line of `asks` and `plus`, by the line's words. */
  lessons: Record<string, { count: number; courseIds: string[]; lineId: string }>;
  sections: Record<OpeningSection, string[]>;
};

/** One of a company's jobs and who is preparing for it, whom only a company that pays reads. */
export async function getCompanyJob({
  jobId,
  organizationId,
  page: askedPage,
}: {
  jobId: string;
  organizationId?: string;
  page?: number;
}): Promise<
  | BrandRefusal
  | {
      /** The ones on the company's page that have lessons, which a line can be tied to. */
      courses: { id: string; title: string }[];
      job: CompanyJobDetail;
      page: number;
      pages: number;
      people: ListedPerson[];
      preparing: number;
      status: "ready";
      subscribed: boolean;
    }
> {
  "use cache: private";

  const reader = await getBrandReader(organizationId);

  if (reader.status !== "ready") {
    return reader;
  }

  if (!isUuid(jobId)) {
    return { status: "notFound" };
  }

  cacheTag(siteTag(reader.organizationId));

  const opening = await db.query.brandOpenings.findFirst({
    where: { id: jobId, organizationId: reader.organizationId },
    with: {
      lines: { orderBy: { position: "asc" }, with: { skills: true, words: true } },
      organization: { columns: {}, with: { brandSite: { columns: { languages: true } } } },
    },
  });

  if (!opening) {
    return { status: "notFound" };
  }

  const page = toListPage(askedPage);

  const search = {
    openingId: opening.id,
    organizationId: reader.organizationId,
    view: "jobs" as const,
  };

  const { lines, organization } = opening;

  const [preparing, people, courses, lessons] = await Promise.all([
    countNamedPeople(search),
    reader.subscribed ? listPeople({ ...search, page }) : [],
    listTeachingCourses(reader.organizationId),
    countLineLessons({
      language: organization.brandSite?.languages[0] ?? "en",
      lines,
      openingId: opening.id,
      organizationId: reader.organizationId,
    }),
  ]);

  return {
    courses: courses.map(({ id, title }) => ({ id, title })),
    job: {
      applyUrl: opening.applyUrl,
      closesOn: opening.closesOn,
      employment: opening.employment,
      id: opening.id,
      isOpen: opening.status === "open",
      language: opening.language,
      lessons: Object.fromEntries(
        lines
          .filter(({ section }) => section === "asks" || section === "plus")
          .flatMap(({ id, skills, words }) => {
            const own = words.find((word) => word.language === opening.language);
            const skillIds = skills.map(({ skillId }) => skillId);
            const courseIds = coursesTeaching({ courses, skillIds }).map((course) => course.id);
            return own ? [[own.text, { count: lessons.get(id) ?? 0, courseIds, lineId: id }]] : [];
          }),
      ),
      pay: opening.pay,
      payCurrency: opening.payCurrency,
      payMax: opening.payMax,
      payMin: opening.payMin,
      payPeriod: opening.payPeriod,
      place: opening.place,
      sections: toOwnSections({ language: opening.language, lines }),
      slug: opening.slug,
      team: opening.team,
      title: opening.title,
      workMode: opening.workMode,
    },
    page,
    pages: countPages(preparing),
    people,
    preparing,
    status: "ready",
    subscribed: reader.subscribed,
  };
}
