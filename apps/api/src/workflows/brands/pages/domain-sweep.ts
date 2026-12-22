import { dueDomains, refreshDomain } from "@zoonk/core/brands/domains/lifecycle";
import { settle } from "../../_shared/workflow-report";

async function dueDomainsStep() {
  "use step";
  return dueDomains();
}

async function checkDomainStep(id: string) {
  "use step";
  return refreshDomain(id);
}
export async function checkBrandDomains() {
  const domains = await dueDomainsStep();

  return settle(
    "brandDomains",
    domains.map(({ id }) => checkDomainStep(id)),
  );
}
