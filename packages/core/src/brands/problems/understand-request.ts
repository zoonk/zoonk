import "server-only";
import { understandBrandNeed } from "@zoonk/ai/tasks/brands/understand-brand-need";
import { type OnboardingDraft, db, eq, foundRow, matching, tables } from "@zoonk/db";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getOnboardingDraftsCacheTag } from "../../cache/tags";
import { unchanged, writeLearnerChange } from "../../learner/_utils/write-learner-change";
import { listCompanyProducts } from "../products/list-company-products";
import { pickProducts } from "../products/pick-products";
import { OFFERED_PRODUCT } from "./_utils/answered-problem";
import { FOR_OUR_MODELS } from "./_utils/for-our-models";
import { findAnsweringProblemId } from "./_utils/merged-problems";
import { hasPersonalDetails } from "./_utils/personal-details";
import { loadRequestFiles } from "./_utils/request-files";
import { readRequestOwner } from "./_utils/request-owner";
import { type BrandUnderstanding } from "./brand-request-contract";
import { loadAnswerPages } from "./company-pages";
import { toCheckedFileLine } from "./file-numbers";
import { type RequestReading } from "./problem-request";
import { type ProblemScope } from "./save-problem";

export type RequestDraft = Pick<
  OnboardingDraft,
  "brandHoldId" | "id" | "language" | "sourceIds" | "status" | "userId"
>;

/** Internal workflow bridge: the request must have been admitted by its own person's start. */
export async function recordRequestRun({
  draftId,
  runId,
}: {
  draftId: string;
  runId: string;
}): Promise<RequestDraft | null> {
  await db
    .update(tables.onboardingDrafts)
    .set({ runId })
    .where(matching.onboardingDrafts({ id: draftId, organizationId: { isNotNull: true } }));

  return db.query.onboardingDrafts
    .findFirst({
      columns: {
        brandHoldId: true,
        id: true,
        language: true,
        sourceIds: true,
        status: true,
        userId: true,
      },
      where: { id: draftId, organizationId: { isNotNull: true } },
    })
    .then((row) => row ?? null);
}

/** A long file says what it's about at its start, and more of it would match every product. */
const MAX_MATCHED_CHARACTERS = 2000;

/** What fits a prompt, the needs most people have first; the search finds any other. */
const MAX_KNOWN_PROBLEMS = 150;

/**
 * The needs people brought, in the words everyone reads, for a reading to recognize one more of. The
 * page's courses stay out: they're wider than one need, and a reading that saw them sent "put my
 * static site online" to lessons on building a portfolio. The search and its judge reach them.
 */
function listKnownProblems({ language, organizationId }: ProblemScope) {
  return db.query.brandProblems.findMany({
    columns: { answerable: true, id: true, title: true },
    limit: MAX_KNOWN_PROBLEMS,
    // oxlint-disable-next-line zoonk/ordered-sort, sort-keys -- A related table's column can't be in a list.
    orderBy: { onboardingDrafts: "desc(count)", id: "asc" },
    where: { ...FOR_OUR_MODELS, language, organizationId },
    with: { products: { columns: { productId: true } } },
  });
}

type KnownProblem = Awaited<ReturnType<typeof listKnownProblems>>[number];

/**
 * The problem the reading recognized. A refused request has none, and one that's personal joins only
 * a problem that lacks nothing, since what this reading says about it can't be shared.
 */
function findRecognized({
  isPersonal,
  outcome,
  problem,
}: {
  isPersonal: boolean;
  outcome: RequestReading["need"]["outcome"];
  problem: KnownProblem | undefined;
}): string | null {
  const asks = outcome === "helps" || outcome === "beyond";
  const isWhole = Boolean(problem?.answerable && problem.products.length > 0);

  return problem && asks && (!isPersonal || isWhole) ? problem.id : null;
}

/**
 * Reads the person's words and file once. What others will read of it is only the need in general
 * words: one that still carries a detail of theirs is kept as theirs alone.
 */
export async function readRequest(draftId: string): Promise<RequestReading | null> {
  const draft = await db.query.onboardingDrafts.findFirst({
    where: { id: draftId, organization: { brandSite: { removedAt: { isNull: true } } } },
    with: { organization: { columns: { name: true } }, user: { columns: { name: true } } },
  });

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
    names: [draft.user.name],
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
      : foundRow(
          await db.query.brandProblems.findFirst({
            extras: {
              productCount: (row) =>
                db.$count(
                  tables.brandProblemProducts,
                  eq(tables.brandProblemProducts.problemId, row.id),
                ),
            },
            where: { id: problemId },
            with: {
              course: { columns: { archivedAt: true } },
              products: { orderBy: { position: "asc" }, where: OFFERED_PRODUCT },
            },
          }),
        );

  if (!problem) {
    return toOwnUnderstanding(reading);
  }

  const { summary, title } = reading.need;
  const shown = { fileLine: reading.fileLine, need: { summary, title } };

  const isOffered = problem.productCount === 0 || problem.products.length > 0;
  const isAnswered = problem.answerable && isOffered && !problem.course?.archivedAt;

  return isAnswered
    ? {
        ...shown,
        isPersonal: false,
        products: problem.products.map(({ line, productId }) => ({ line, productId })),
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
    const count =
      (
        await tx
          .update(tables.onboardingDrafts)
          .set({ brandProblemId: problemId, status: "understood", understanding })
          .where(matching.onboardingDrafts({ id: draftId, status: { ne: "understood" }, userId }))
      ).rowCount ?? 0;

    return count === 0 ? unchanged(null) : null;
  });

  revalidateCacheTags([getOnboardingDraftsCacheTag(userId)]);
  return understanding;
}

export async function failRequest(draftId: string): Promise<void> {
  await db
    .update(tables.onboardingDrafts)
    .set({ status: "failed" })
    .where(matching.onboardingDrafts({ id: draftId, status: "understanding" }));

  const owner = await readRequestOwner(draftId);

  if (owner) {
    revalidateCacheTags([getOnboardingDraftsCacheTag(owner.userId)]);
  }
}
