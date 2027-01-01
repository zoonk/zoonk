import "server-only";
import { getRequestInstant } from "../../learner/facts/request-instant";
import { type BrandRefusal } from "../_utils/brand-actor";
import { getBrandReader } from "../_utils/brand-reader";
import { countPages, toListPage } from "../_utils/list-page";
import { countRecentLearners } from "../numbers/_utils/weekly-learners";
import { type PeopleView } from "./_utils/named-people";
import { type ListedPerson, countUnnamed, countViews, listPeople } from "./_utils/people-page";

export { PEOPLE_VIEWS, type PeopleView } from "./_utils/named-people";

export type { ListedPerson } from "./_utils/people-page";

export type PeopleList = {
  counts: Record<PeopleView, number>;
  page: number;
  pages: number;
  people: ListedPerson[];
  /** People who learn or follow but never accepted what the company sees, guests included. */
  unnamed: number;
  view: PeopleView;
};

/**
 * Who learns with the company and follows it, the newest first. A company that doesn't subscribe
 * gets how many there are, never who they are.
 */
export async function listBrandPeople({
  organizationId,
  page: askedPage,
  view = "everyone",
}: { organizationId?: string; page?: number; view?: PeopleView } = {}): Promise<
  | BrandRefusal
  | (PeopleList & { status: "ready" })
  | {
      /** In the last seven days. */
      recentLearners: number;
      status: "counted";
    }
> {
  "use cache: private";

  const reader = await getBrandReader(organizationId);

  if (reader.status !== "ready") {
    return reader;
  }

  const company = { organizationId: reader.organizationId };

  if (!reader.subscribed) {
    const recentLearners = await countRecentLearners({
      ...company,
      now: await getRequestInstant(),
    });

    return { recentLearners, status: "counted" };
  }

  const page = toListPage(askedPage);

  const [counts, people, unnamed] = await Promise.all([
    countViews(company.organizationId),
    listPeople({ ...company, page, view }),
    countUnnamed(company.organizationId),
  ]);

  return { counts, page, pages: countPages(counts[view]), people, status: "ready", unnamed, view };
}
