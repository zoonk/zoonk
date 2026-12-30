import "server-only";
import { type TransactionClient, db, eq, foundRow, inArray, tables } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { normalizeString } from "@zoonk/utils/string";
import { publishForOwner } from "../brands/changes/publish-brand-changes";
import { sitePageTags } from "../brands/sites/get-site";
import { revalidateCourseContent } from "../cache/revalidate-course-content";
import { getProblemIdentityKey } from "../library/identity/kinds/problem-identity";
import {
  DEMO_COMPANY,
  DEMO_COMPANY_ID,
  DEMO_COURSE,
  DEMO_LANGUAGE,
  DEMO_PAGE,
  DEMO_PROBLEMS,
  DEMO_PRODUCT,
} from "./_utils/demo-company";
import { getRepairActor } from "./_utils/repair-actor";

const WRITTEN_BY_HAND = { model: "none", promptVersion: "demo", runId: "demo" };

export type DemoCompanyWrite =
  | { status: "forbidden" | "missingScope" | "noReviewer" | "unauthorized" }
  | { exists: boolean; status: "preview" }
  | { status: "notWritten"; why: string }
  | { status: "written" };

function findReviewer() {
  const email = process.env.STORE_REVIEW_EMAIL?.toLowerCase();

  return email
    ? db.query.users.findFirst({ columns: { id: true }, where: { email, storeReviewer: true } })
    : undefined;
}

async function removeDemo(tx: TransactionClient): Promise<void> {
  const emails = DEMO_PROBLEMS.flatMap(({ asked }) => asked.map(({ email }) => email));

  // Neither these nor its plan go with the company by themselves.
  await tx
    .delete(tables.contentFixes)
    .where(eq(tables.contentFixes.organizationId, DEMO_COMPANY_ID));

  await tx
    .delete(tables.subscriptions)
    .where(eq(tables.subscriptions.referenceId, DEMO_COMPANY_ID));

  await tx.delete(tables.users).where(inArray(tables.users.email, emails));
  await tx.delete(tables.organizations).where(eq(tables.organizations.id, DEMO_COMPANY_ID));
}

/** With no website it has no domain either, and going live takes one, so nobody can make it public. */
async function writeCompany(
  tx: TransactionClient,
  { now, reviewerId }: { now: Date; reviewerId: string },
): Promise<string> {
  const organizationId = DEMO_COMPANY_ID;

  await tx
    .insert(tables.organizations)
    .values({
      ...DEMO_COMPANY,
      id: organizationId,
      links: [],
      logoOwedAt: null,
      topicsOwedAt: null,
    });

  await tx
    .insert(tables.brandSites)
    .values({
      academyMailedAt: now,
      claimedAt: now,
      languages: [DEMO_LANGUAGE],
      organizationId,
      previewKey: crypto.randomUUID(),
      setupRemindedAt: now,
      state: "draft",
    });

  await tx
    .insert(tables.brandPages)
    .values({ ...DEMO_PAGE, language: DEMO_LANGUAGE, organizationId });

  await tx.insert(tables.members).values({ organizationId, role: "owner", userId: reviewerId });

  // Without a price for our AI, no work of the company's is ever admitted.
  await tx
    .insert(tables.subscriptions)
    .values({
      plan: "company",
      provider: "zoonk",
      providerSubscriptionId: "demo-company",
      referenceId: organizationId,
      status: "active",
    });

  const { about, line, ...product } = DEMO_PRODUCT;

  const { id: productId } = foundRow(
    await tx
      .insert(tables.products)
      .values({
        ...product,
        ...WRITTEN_BY_HAND,
        normalizedName: normalizeString(product.name).replaceAll(" ", ""),
        organizationId,
        position: 0,
        website: "https://zoonk-demo.example.com",
        wordsOwedAt: null,
      })
      .returning(),
  );

  await tx.insert(tables.productWords).values({ about, language: DEMO_LANGUAGE, line, productId });
  return productId;
}

async function writeCustomers(tx: TransactionClient, now: Date): Promise<string> {
  const organizationId = DEMO_COMPANY_ID;

  const problems = await tx
    .insert(tables.brandProblems)
    .values(
      DEMO_PROBLEMS.map(({ summary, title }) => ({
        answerable: true,
        identityKey: getProblemIdentityKey(title),
        language: DEMO_LANGUAGE,
        organizationId,
        summary,
        title,
      })),
    )
    .returning();

  const asked = DEMO_PROBLEMS.flatMap(({ asked: people }, index) =>
    people.map((person) => ({ ...person, problemId: foundRow(problems.slice(index)).id })),
  );

  const users = await tx
    .insert(tables.users)
    .values(
      asked.map(({ email, name }) => ({
        analyticsDisabled: true,
        email,
        emailVerified: true,
        name,
        storeReviewer: true,
      })),
    )
    .returning();

  const idOf = new Map(users.map(({ email, id }) => [email, id]));

  const requests = asked.flatMap(({ daysAgo, email, problemId, words }) => {
    const userId = idOf.get(email);
    const at = new Date(now.getTime() - daysAgo * MS_PER_DAY);
    return userId ? [{ at, problemId, userId, words }] : [];
  });

  await tx
    .insert(tables.brandPeople)
    .values(
      requests.map(({ at, userId }) => ({
        consentedAt: at,
        createdAt: at,
        organizationId,
        userId,
      })),
    );

  await tx
    .insert(tables.onboardingDrafts)
    .values(
      requests.map(({ at, problemId, userId, words }) => ({
        brandProblemId: problemId,
        createdAt: at,
        language: DEMO_LANGUAGE,
        organizationId,
        prompt: words,
        status: "understood" as const,
        timeZone: "UTC",
        userId,
      })),
    );

  return foundRow(problems.slice(-1)).id;
}

/**
 * The private company an AI tool's reviewers sign in to, with the login the app stores have. It
 * belongs to that account alone and never goes live. Writing it again starts it over: what a
 * reviewer changed goes, and its customers' questions are recent again.
 */
export async function writeDemoCompany({ apply }: { apply: boolean }): Promise<DemoCompanyWrite> {
  const { actor, audit } = await getRepairActor({
    apply,
    event: "staff.demo-company",
    target: { organizationId: DEMO_COMPANY_ID },
  });

  if (actor.status !== "ready") {
    audit({ status: actor.status });
    return { status: actor.status };
  }

  const reviewer = await findReviewer();

  if (!reviewer) {
    audit({ status: "noReviewer" });
    return { status: "noReviewer" };
  }

  if (!apply) {
    const company = await db.query.organizations.findFirst({
      columns: { id: true },
      where: { id: DEMO_COMPANY_ID },
    });

    audit({ status: "preview" });
    return { exists: company !== undefined, status: "preview" };
  }

  const now = new Date();

  const { problemId, productId } = await db.transaction(async (tx) => {
    await removeDemo(tx);
    const product = await writeCompany(tx, { now, reviewerId: reviewer.id });
    return { problemId: await writeCustomers(tx, now), productId: product };
  });

  const course = await publishForOwner({
    input: {
      fixes: [{ changes: [{ create: { ...DEMO_COURSE, problemId, productId }, model: "Course" }] }],
      reason: "The demo's course",
    },
    organizationId: DEMO_COMPANY_ID,
  });

  revalidateCourseContent(sitePageTags(DEMO_COMPANY_ID));

  const isWritten =
    course.status === "published" && course.fixes.every(({ status }) => status === "applied");

  audit({ status: isWritten ? "written" : "notWritten" });
  return isWritten ? { status: "written" } : { status: "notWritten", why: JSON.stringify(course) };
}
