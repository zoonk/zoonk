import { collectCourseContentTags } from "@zoonk/core/cache/revalidate-course-content";
import { dueDomains, refreshDomain } from "@zoonk/core/domains/lifecycle";
import { deliverCourseContent } from "../_shared/course-content-notification";
import { settle } from "../_shared/workflow-report";

async function dueDomainsStep() {
  "use step";
  return dueDomains();
}

async function checkDomainStep(id: string) {
  "use step";
  return collectCourseContentTags(() => refreshDomain(id));
}

export async function checkOwnDomains() {
  const domains = await dueDomainsStep();

  await settle(
    "ownDomains",
    domains.map(({ id }) => deliverCourseContent(checkDomainStep(id))),
  );
}
