import "server-only";
import { understandBrandNeed } from "@zoonk/ai/tasks/brands/understand-brand-need";
import {
  type OnboardingDraft,
  type TransactionClient,
  and,
  listOf,
  or,
  prisma,
  queryRows,
  related,
  sql,
} from "@zoonk/db";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getOnboardingDraftsCacheTag } from "../../cache/tags";
import { unchanged, writeLearnerChange } from "../../learner/_utils/write-learner-change";
import { toProvenanceData } from "../../library/_utils/library-rows";
import { type ProblemIdentityRequest } from "../../library/identity/_utils/identity-requests";
import { getProblemIdentityKey } from "../../library/identity/kinds/problem-identity";
import { listCompanyProducts } from "../products/list-company-products";
import { pickProducts } from "../products/pick-products";
import { isOfferedProduct } from "./_utils/answered-problem";
import { type ProblemScope, findRecognized, listKnownProblems } from "./_utils/known-problems";
import { findAnsweringProblemId } from "./_utils/merged-problems";
import { hasPersonalDetails } from "./_utils/personal-details";
import { loadRequestFiles } from "./_utils/request-files";
import { readRequestOwner } from "./_utils/request-owner";
import { type BrandUnderstanding } from "./brand-request-contract";
import { loadAnswerPages } from "./company-pages";
import { toCheckedFileLine } from "./file-numbers";
import { type RequestReading } from "./problem-request";

const PROBLEM_LOCK_NAMESPACE = 51_886;

export type RequestDraft = Pick<
  OnboardingDraft,
  "brandHoldId" | "id" | "language" | "status" | "userId"
> & { sourceIds: string[] };

/** Internal workflow bridge: the request must have been admitted by its own person's start. */
export async function recordRequestRun({
  draftId,
  runId,
}: {
  draftId: string;
  runId: string;
}): Promise<RequestDraft | null> {
  await prisma.orm.public.OnboardingDraft.where((row) =>
    and(row.id.eq(draftId), row.organizationId.isNotNull()),
  ).updateAndCount({ runId });

  const draft = await prisma.orm.public.OnboardingDraft.where((row) =>
    and(row.id.eq(draftId), row.organizationId.isNotNull()),
  )
    .select("brandHoldId", "id", "language", "sourceIds", "status", "userId")
    .first();

  return draft && { ...draft, sourceIds: listOf(draft.sourceIds) };
}

/** A long file says what it's about at its start, and more of it would match every product. */
const MAX_MATCHED_CHARACTERS = 2000;

/**
 * Reads the person's words and file once. What others will read of it is only the need in general
 * words: one that still carries a detail of theirs is kept as theirs alone.
 */
export async function readRequest(draftId: string): Promise<RequestReading | null> {
  const draft = await prisma.orm.public.OnboardingDraft.where((row) =>
    and(
      row.id.eq(draftId),
      row.organization.some((organization) =>
        organization.brandSite.some((brandSite) => brandSite.removedAt.isNull()),
      ),
    ),
  )
    .include("organization", (organization) => organization.select("name"))
    .include("user", (user) => user.select("name"))
    .first();

  if (!draft?.organizationId || !draft.organization) {
    return null;
  }

  const { language, organizationId, prompt, userId } = draft;

  const [offered, files, problems] = await Promise.all([
    listCompanyProducts({ language, organizationId }),
    loadRequestFiles(draft),
    listKnownProblems({ language, organizationId }),
  ]);

  const { described, named } = pickProducts({
    products: offered,
    words: [prompt, files?.text.slice(0, MAX_MATCHED_CHARACTERS) ?? ""].join("\n"),
  });

  const products = [...described, ...named];

  const { data, provenance } = await understandBrandNeed({
    analytics: { contentScope: "personal", distinctId: userId },
    company: draft.organization.name,
    file: files?.text ?? null,
    language,
    problems: problems.map(({ title }, index) => ({ key: `N${index + 1}`, title })),
    products: products.map(({ description, line, name }, index) => ({
      key: `P${index + 1}`,
      line: index < described.length ? (line ?? description) : null,
      name,
    })),
    words: prompt,
  });

  const { fileLine, isPersonal, outcome, sameAs, searchTerms, summary, title } = data;

  const helping = data.products.flatMap(({ key, line }) => {
    const product = products[Number(key.slice(1)) - 1];
    // One read by its name alone is shown in the company's own words.
    return product
      ? [{ line: line || (product.line ?? product.description), productId: product.id }]
      : [];
  });

  const companyText = await loadAnswerPages({ organizationId, productIds: [], query: title });

  const carriesDetails = hasPersonalDetails({
    companyText: [
      companyText,
      ...offered.map(({ description, line, name }) => `${name} ${line ?? description}`),
    ].join("\n"),
    names: [related(draft.user).name],
    personText: [
      prompt,
      files?.whole ?? "",
      ...(files?.files ?? []).map((file) => file.title),
    ].join("\n"),
    shared: [title, summary, ...searchTerms, ...helping.map((product) => product.line)],
  });

  const isTheirs = isPersonal || carriesDetails;

  return {
    fileLine: toCheckedFileLine({ file: files?.whole ?? null, line: fileLine }),
    isPersonal: isTheirs,
    need: { outcome, searchTerms, summary, title },
    organizationId,
    problemId: findRecognized({
      isPersonal: isTheirs,
      outcome,
      problem: problems[Number(sameAs.slice(1)) - 1],
    }),
    products: helping,
    provenance,
  };
}

async function findLatestProblemId(
  { language, organizationId }: ProblemScope,
  db: TransactionClient = prisma,
): Promise<string | null> {
  const latest = await db.orm.public.BrandProblem.where({ language, organizationId })
    .orderBy((row) => row.id.desc())
    .select("id")
    .first();

  return latest?.id ?? null;
}

/** Read before searching, so the save knows whether a problem landed since. */
export function readLatestProblem(scope: ProblemScope): Promise<string | null> {
  return findLatestProblemId(scope);
}

export type SavedProblem = { problemId: string; status: "saved" } | { status: "searchAgain" };

/**
 * Two people can bring one new problem at once in different words, which no unique key catches. So
 * a company's new problems are saved one at a time, and one that landed since this search sends it
 * back to look again instead of making a second.
 */
export async function saveProblem({
  latestId,
  reading,
  request,
}: {
  latestId: string | null;
  reading: RequestReading;
  request: ProblemIdentityRequest;
}): Promise<SavedProblem> {
  const { language, organizationId, summary, title } = request;

  return prisma.transaction(async (tx) => {
    const lockKey = `${organizationId}:${language}`;

    await queryRows(
      sql`SELECT pg_advisory_xact_lock(${PROBLEM_LOCK_NAMESPACE}::int, hashtext(${lockKey}))::text`,
      {},
      tx,
    );

    if ((await findLatestProblemId({ language, organizationId }, tx)) !== latestId) {
      return { status: "searchAgain" };
    }

    const { id: problemId } = await tx.orm.public.BrandProblem.select("id").create({
      ...toProvenanceData(reading.provenance),
      answerable: reading.need.outcome === "helps",
      identityKey: getProblemIdentityKey(title),
      language,
      organizationId,
      summary,
      title,
    });

    await tx.orm.public.BrandProblemProduct.createAndCount(
      toProblemProducts(reading).map((product) => ({ ...product, problemId })),
    );

    return { problemId, status: "saved" };
  });
}

function toProblemProducts({ products }: Pick<RequestReading, "products">) {
  return products.map(({ line, productId }, position) => ({ line, position, productId }));
}

/**
 * A problem no one had read with the company's products, such as a page's suggestion or one from its
 * tickets, or that nothing solved until now, gets what helps with it from this reading.
 */
export async function linkHelpingProducts({
  problemId: matchedId,
  reading,
}: {
  problemId: string;
  reading: RequestReading;
}): Promise<void> {
  if (reading.need.outcome !== "helps" || reading.isPersonal) {
    return;
  }

  const problemId = await findAnsweringProblemId(matchedId);

  await prisma.transaction(async (tx) => {
    const count = await tx.orm.public.BrandProblem.where((row) =>
      and(or(row.answerable.eq(false), row.products.none()), row.id.eq(problemId)),
    ).updateAndCount({ answerable: true });

    if (count > 0) {
      await tx.orm.public.BrandProblemProduct.createAndCount(
        toProblemProducts(reading).map((product) => ({ ...product, problemId })),
        { onConflict: "skip" },
      );
    }
  });
}

function toOwnUnderstanding({
  fileLine,
  isPersonal,
  need: { outcome, summary, title },
  products,
}: RequestReading): BrandUnderstanding {
  if (outcome === "unclear" || outcome === "unsafe") {
    return { status: outcome };
  }

  return outcome === "helps"
    ? { fileLine, isPersonal, need: { summary, title }, products, status: "helps" }
    : { fileLine, need: { summary, title }, status: "beyond" };
}

/** What helps is the problem's own list, which is what its lessons use. */
async function toUnderstanding({
  problemId,
  reading,
}: {
  problemId: string | null;
  reading: RequestReading;
}): Promise<BrandUnderstanding> {
  const { outcome } = reading.need;

  const problem =
    problemId === null || outcome === "unclear" || outcome === "unsafe"
      ? null
      : await prisma.orm.public.BrandProblem.where({ id: problemId })
          .include("course", (course) => course.select("archivedAt"))
          .include("products", (products) =>
            products.combine({
              offered: products.where(isOfferedProduct).orderBy((row) => row.position.asc()),
              total: products.count(),
            }),
          )
          .firstOrThrow();

  if (!problem) {
    return toOwnUnderstanding(reading);
  }

  const { summary, title } = reading.need;
  const shown = { fileLine: reading.fileLine, need: { summary, title } };

  const isOffered = problem.products.total === 0 || problem.products.offered.length > 0;
  const isAnswered = problem.answerable && isOffered && !problem.course?.archivedAt;

  return isAnswered
    ? {
        ...shown,
        isPersonal: false,
        products: problem.products.offered.map(({ line, productId }) => ({ line, productId })),
        status: "helps",
      }
    : { ...shown, status: "beyond" };
}

export async function completeRequest({
  draftId,
  problemId: matchedId,
  reading,
}: {
  draftId: string;
  problemId: string | null;
  reading: RequestReading;
}): Promise<BrandUnderstanding> {
  const problemId = matchedId && (await findAnsweringProblemId(matchedId));
  const understanding = await toUnderstanding({ problemId, reading });
  const owner = await readRequestOwner(draftId);

  if (!owner) {
    return understanding;
  }

  const { userId } = owner;

  await writeLearnerChange({ userId }, async (tx) => {
    const count = await tx.orm.public.OnboardingDraft.where((row) =>
      and(row.id.eq(draftId), row.status.neq("understood"), row.userId.eq(userId)),
    ).updateAndCount({ brandProblemId: problemId, status: "understood", understanding });

    return count === 0 ? unchanged(null) : null;
  });

  revalidateCacheTags([getOnboardingDraftsCacheTag(userId)]);
  return understanding;
}

export async function failRequest(draftId: string): Promise<void> {
  await prisma.orm.public.OnboardingDraft.where({
    id: draftId,
    status: "understanding",
  }).updateAndCount({ status: "failed" });

  const owner = await readRequestOwner(draftId);

  if (owner) {
    revalidateCacheTags([getOnboardingDraftsCacheTag(owner.userId)]);
  }
}
