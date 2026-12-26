import "server-only";
import { type OnboardingDraft, type TransactionClient, db, eq, foundRow, tables } from "@zoonk/db";
import { getLocaleFromRequest } from "@zoonk/utils/locale-request";
import { headers } from "next/headers";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getAllowanceCacheTag, getOnboardingDraftsCacheTag } from "../../cache/tags";
import {
  type EntitlementViewer,
  getEntitlementViewer,
} from "../../entitlements/_utils/entitlement-viewer";
import { findReachedUsageLimit } from "../../entitlements/_utils/reached-usage-limit";
import { type RefusedUsage, type UsageDecision } from "../../entitlements/contract";
import { unchanged, writeLearnerChange } from "../../learner/_utils/write-learner-change";
import { COMPANY_WRITER } from "../../library/courses/whole-course";
import { findOwnSources, giveSources } from "../../library/sources/own-sources";
import { type LearnerSession, getLearnerSession } from "../../users/get-session";
import { settleHoldInWrite } from "../billing/charges";
import { ANSWERED_PROBLEM, OFFERED_PRODUCT } from "./_utils/answered-problem";
import { claimRequest } from "./_utils/claim-request";
import { findAnsweringProblemId } from "./_utils/merged-problems";
import { type OpenBrandSite, findOpenBrandSite, pickSiteLanguage } from "./_utils/open-brand-site";
import { pickReaderLanguage } from "./_utils/reader-language";
import { toBrandRequestView } from "./_utils/request-view";
import {
  type BrandRequestInput,
  type BrandRequestView,
  type BrandUnderstanding,
} from "./brand-request-contract";

type Read = { request: BrandRequestView; status: "read" | "reading" };

export type StartBrandRequestResult =
  | Read
  | RefusedUsage
  | { sourceIds: string[]; status: "materialUnavailable" }
  | { status: "notFound" }
  | { status: "unauthorized" };

type Started = Exclude<UsageDecision, { status: "allowed" }> | { draft: OnboardingDraft };

type RequestData = {
  language: string;
  organizationId: string;
  prompt: string;
  readerLanguage: string;
  sourceIds: string[];
  timeZone: string;
  userId: string;
};

/**
 * A request corrected before any plan came from it no longer counts as something someone asked, and
 * keeps nothing set aside.
 */
async function dropReplaced(
  tx: TransactionClient,
  {
    organizationId,
    replacing,
    userId,
  }: { organizationId: string; replacing?: string; userId: string },
): Promise<void> {
  const replaced =
    replacing &&
    (await tx.query.onboardingDrafts.findFirst({
      where: { goals: false, id: replacing, organizationId, userId },
    }));

  if (!replaced) {
    return;
  }

  foundRow(
    await tx
      .delete(tables.onboardingDrafts)
      .where(eq(tables.onboardingDrafts.id, replaced.id))
      .returning({ id: tables.onboardingDrafts.id }),
  );

  if (replaced.brandHoldId) {
    await settleHoldInWrite(tx, replaced.brandHoldId);
  }
}

function findSuggestedProblem({
  data: { language, organizationId },
  problemId,
}: {
  data: RequestData;
  problemId: string;
}) {
  return db.query.brandProblems
    .findFirst({
      where: { ...ANSWERED_PROBLEM, id: problemId, language, organizationId },
      with: {
        course: { columns: { model: true } },
        products: { orderBy: { position: "asc" }, where: OFFERED_PRODUCT },
      },
    })
    .then((row) => row ?? null);
}

type SuggestedProblem = NonNullable<Awaited<ReturnType<typeof findSuggestedProblem>>>;

/** Its products are known, or its company wrote the course that answers it. */
function isUnderstood({ course, products }: SuggestedProblem): boolean {
  return products.length > 0 || course?.model === COMPANY_WRITER;
}

/** What helps with it is known already, so nothing is read and nothing is claimed. */
async function startFromProblem({
  data,
  problem,
  replacing,
}: {
  data: RequestData;
  problem: SuggestedProblem;
  replacing?: string;
}): Promise<OnboardingDraft> {
  const { organizationId, userId } = data;

  const understanding: BrandUnderstanding = {
    fileLine: null,
    isPersonal: false,
    need: { summary: problem.summary, title: problem.title },
    products: problem.products.map(({ line, productId }) => ({ line, productId })),
    status: "helps",
  };

  return writeLearnerChange({ userId }, async (tx) => {
    await dropReplaced(tx, { organizationId, replacing, userId });

    return tx
      .insert(tables.onboardingDrafts)
      .values({
        ...data,
        brandProblemId: problem.id,
        prompt: problem.title,
        sourceIds: [],
        status: "understood",
        understanding,
      })
      .returning()
      .then(foundRow);
  });
}

/**
 * The learner's lock makes finding the request already being read and saving a new one a single
 * step, so a box sent twice is read, and claimed, once.
 */
async function startReading({
  data,
  replacing,
  viewer,
}: {
  data: RequestData;
  replacing?: string;
  viewer: EntitlementViewer;
}): Promise<Started> {
  const { language, organizationId, prompt, sourceIds, userId } = data;

  return writeLearnerChange<Started>({ userId }, async (tx) => {
    const reading = await tx.query.onboardingDrafts.findFirst({
      orderBy: { createdAt: "desc" },
      where: {
        language,
        organizationId,
        prompt,
        sourceIds: { eq: sourceIds },
        status: "understanding",
        userId,
      },
    });

    if (reading) {
      return unchanged({ draft: reading });
    }

    const usage = await claimRequest({ organizationId, transaction: tx, viewer });

    if (usage.status !== "allowed") {
      return unchanged(usage);
    }

    await dropReplaced(tx, { organizationId, replacing, userId });
    await giveSources(tx, { organizationId, sourceIds, userId });

    return {
      draft: foundRow(
        await tx
          .insert(tables.onboardingDrafts)
          .values({ ...data, brandHoldId: usage.brandHoldId })
          .returning(),
      ),
    };
  });
}

async function startWithWords({
  data,
  replacing,
  session,
}: {
  data: RequestData;
  replacing?: string;
  session: LearnerSession;
}): Promise<StartBrandRequestResult> {
  const { userId } = data;

  // A guest with no goal left would read what they need and then be refused its plan.
  const limit = session.user.isAnonymous
    ? await findReachedUsageLimit({ kind: "goal", tier: "guest", userId })
    : null;

  if (limit) {
    return { limit, status: "limitReached" };
  }

  const uploads = await findOwnSources({
    organizationId: session.site?.organizationId,
    origin: "upload",
    sourceIds: data.sourceIds,
    userId,
  });

  if (uploads.unresolved.length > 0) {
    return { sourceIds: uploads.unresolved, status: "materialUnavailable" };
  }

  const viewer = await getEntitlementViewer();

  if (!viewer) {
    return { status: "unauthorized" };
  }

  const started = await startReading({
    data: { ...data, sourceIds: uploads.resolved },
    replacing,
    viewer,
  });

  return "draft" in started
    ? { request: await toBrandRequestView(started.draft), status: "reading" }
    : started;
}

function toRequestData({
  browserLanguage,
  input,
  session,
  site,
}: {
  browserLanguage: string;
  input: BrandRequestInput;
  session: LearnerSession;
  site: OpenBrandSite;
}): RequestData {
  return {
    language: pickSiteLanguage({ language: input.language, languages: site.languages }),
    organizationId: site.organizationId,
    prompt: input.words ?? "",
    readerLanguage: pickReaderLanguage({
      asked: input.language,
      browser: browserLanguage,
      offered: site.languages,
    }),
    sourceIds: input.sourceIds ?? [],
    timeZone: input.timeZone ?? "UTC",
    userId: session.user.id,
  };
}

/**
 * What a person brings to a company's page: words, a file, or a problem the page suggests. Requires
 * a session, guests included. A new request claims a little AI allowance before it's read; the
 * caller starts its run.
 */
export async function startBrandRequest({
  brandSlug,
  input,
}: {
  brandSlug: string;
  input: BrandRequestInput;
}): Promise<StartBrandRequestResult> {
  const session = await getLearnerSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  const site = await findOpenBrandSite({ brandSlug, session });

  if (!site) {
    return { status: "notFound" };
  }

  const request = await headers();

  const browserLanguage = getLocaleFromRequest({ acceptLanguage: request.get("accept-language") });

  const data = toRequestData({ browserLanguage, input, session, site });
  const { problemId, replacing } = input;

  const problem = problemId
    ? await findSuggestedProblem({ data, problemId: await findAnsweringProblemId(problemId) })
    : null;

  if (problemId && !problem) {
    return { status: "notFound" };
  }

  // The first person to pick a new page's suggestion has it read as if they had typed it.
  if (!problem || !isUnderstood(problem)) {
    const asked = problem ? { ...data, prompt: problem.title, sourceIds: [] } : data;
    const result = await startWithWords({ data: asked, replacing, session });

    if (result.status === "reading") {
      const { id } = session.user;
      revalidateCacheTags([getAllowanceCacheTag(id), getOnboardingDraftsCacheTag(id)]);
    }

    return result;
  }

  const draft = await startFromProblem({ data, problem, replacing });
  return { request: await toBrandRequestView(draft), status: "read" };
}
