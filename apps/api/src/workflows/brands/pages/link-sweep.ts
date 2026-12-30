import { deliverCourseContent } from "../../_shared/course-content-notification";
import { settle } from "../../_shared/workflow-report";
import {
  findBrandLinksStep,
  giveUpOnLinksStep,
  listBrandsOwedLinksStep,
} from "../steps/website-steps";

async function findLinks(organizationId: string): Promise<void> {
  try {
    await deliverCourseContent(findBrandLinksStep(organizationId));
    // oxlint-disable-next-line zoonk/no-silent-catch -- A website that doesn't answer has no accounts to show, and nothing of ours to fix.
  } catch {
    await giveUpOnLinksStep(organizationId);
  }
}

/** The accounts on social networks that brands' own websites link to. */
export async function findOwedLinks() {
  const brands = await listBrandsOwedLinksStep();

  await settle(
    "brandLinks",
    brands.map((id) => findLinks(id)),
  );
}
