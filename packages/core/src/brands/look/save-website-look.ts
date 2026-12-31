import "server-only";
import { type Filter, db, matching, tables } from "@zoonk/db";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { sitePageTags } from "../sites/get-site";
import { findCompanyWebsite } from "./company-website";
import { keepWebsiteLook } from "./keep-website-look";
import { readWebsiteLook } from "./read-website-look";

const WITHOUT_LOOK = {
  look: { isNull: true },
  removedAt: { isNull: true },
} satisfies Filter<"brandSites">;

/**
 * Internal workflow bridge: a company's first look, read off its own website while its page is made.
 * It shows once someone proves the website is theirs, as its logo does.
 */
export async function saveWebsiteLook(organizationId: string): Promise<void> {
  const site = await findCompanyWebsite(organizationId, WITHOUT_LOOK);
  const read = site && (await readWebsiteLook(site));

  if (!read) {
    return;
  }

  await db
    .update(tables.brandSites)
    .set({ look: await keepWebsiteLook({ organizationId, read }) })
    .where(matching.brandSites({ ...WITHOUT_LOOK, organizationId }));

  revalidateCourseContent(sitePageTags(organizationId));
}
