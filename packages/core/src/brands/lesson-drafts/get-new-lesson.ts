import "server-only";
import { type BrandRefusal } from "../_utils/brand-actor";
import { type TeamPage, openTeamPage } from "../_utils/team-page";
import { hasDraftRoom } from "./_utils/draft-room";

/** What starting a lesson takes: whether the company may, and the products it can be about. */
export async function getNewLesson({
  organizationId: company,
}: { organizationId?: string } = {}): Promise<
  BrandRefusal | { canAdd: boolean; page: TeamPage; status: "ready" }
> {
  "use cache: private";

  const opened = await openTeamPage({ company });

  if (opened.status !== "ready") {
    return opened;
  }

  const { organizationId, page } = opened;
  return { canAdd: await hasDraftRoom({ adds: 1, organizationId }), page, status: "ready" };
}
