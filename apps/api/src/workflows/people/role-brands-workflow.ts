import { describeCompany } from "@zoonk/core/brands/pages/found-company";
import { searchPage } from "@zoonk/core/brands/pages/generation";
import { collectCourseContentTags } from "@zoonk/core/cache/revalidate-course-content";
import { type OwedFollowUp } from "@zoonk/core/follow-ups/follow-up-contract";
import { type Lookup, finishLookup, takeLookup } from "@zoonk/core/people/brands/matches";
import {
  type Description,
  canMakePage,
  findWebsite,
  saveWebsite,
} from "@zoonk/core/people/brands/website";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { getWorkflowMetadata } from "workflow";
import { deliverCourseContent } from "../_shared/course-content-notification";
import { startOnce } from "../_shared/run-token";
import { settle } from "../_shared/workflow-report";
import { saveBrandLogoStep } from "../brands/steps/logo-steps";

type Request = Extract<OwedFollowUp, { kind: "findRoleBrands" }>;
type Reading = Parameters<typeof canMakePage>[0];

async function takeLookupStep(input: Lookup & { userId: string }) {
  "use step";
  return takeLookup(input);
}

async function findWebsiteStep(input: Parameters<typeof findWebsite>[0]) {
  "use step";
  return findWebsite(input);
}

async function searchStep(input: Parameters<typeof searchPage>[0]) {
  "use step";
  return searchPage(input);
}

async function checkSiteStep(input: Reading) {
  "use step";
  return canMakePage(input);
}

async function describeStep(input: Reading & { language: string }): Promise<Description> {
  "use step";
  return { ...(await describeCompany(input)), language: input.language };
}

async function saveWebsiteStep(input: Parameters<typeof saveWebsite>[0]) {
  "use step";
  return saveWebsite(input);
}

async function finishLookupStep(input: Parameters<typeof finishLookup>[0]) {
  "use step";
  return collectCourseContentTags(() => finishLookup(input));
}

async function makeBrandIfFound({ runId, site }: { runId: string; site: Reading["site"] | null }) {
  if (!site || !(await checkSiteStep({ runId, site }))) {
    return null;
  }

  const results = await settle(
    "describeCompany",
    SUPPORTED_LOCALES.map((language) => describeStep({ language, runId, site })),
  );

  const descriptions = results.flatMap((result) =>
    result.status === "fulfilled" ? [result.value] : [],
  );

  if (descriptions.length === 0) {
    throw new Error("No company description completed");
  }

  return saveWebsiteStep({ descriptions, site });
}

async function resolveWebsite({ key, runId }: Lookup, { city, country }: Request["input"]) {
  const result = await findWebsiteStep({ city, country, key, runId });

  if ("cancelled" in result) {
    return;
  }

  const site = "domain" in result ? await searchStep({ domain: result.domain, runId }) : null;

  const organizationId =
    "organizationId" in result
      ? result.organizationId
      : await makeBrandIfFound({ runId, site: "site" in result ? result.site : site });

  if (organizationId) {
    await settle("brandLogo", [deliverCourseContent(saveBrandLogoStep(organizationId))]);
  }

  return organizationId;
}

async function findOne(lookup: Lookup, { input, userId }: Request) {
  if (!(await takeLookupStep({ ...lookup, userId }))) {
    return;
  }

  const [result] = await settle("findRoleBrand", [resolveWebsite(lookup, input)] as const);
  const organizationId = result.status === "fulfilled" ? result.value : undefined;

  await deliverCourseContent(
    finishLookupStep({
      ...lookup,
      failed: organizationId === undefined,
      organizationId: organizationId ?? null,
    }),
  );
}

async function roleBrandsWorkflow(request: Request) {
  "use workflow";
  const { workflowRunId: runId } = getWorkflowMetadata();
  await Promise.all(request.input.keys.map((key) => findOne({ key, runId }, request)));
}

export function startRoleBrands(request: Request) {
  return startOnce(roleBrandsWorkflow, [request], `role-brands:${request.id}:${request.revision}`);
}
