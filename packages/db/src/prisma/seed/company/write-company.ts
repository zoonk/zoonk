import { normalizeString } from "@zoonk/utils/string";
import { type TransactionClient } from "../../../index";
import { SEED_PROVENANCE } from "../_utils/provenance";
import { seedId } from "../_utils/seed-id";
import { seedAccounts } from "../accounts";
import { libraryIds } from "../library/library-ids";
import { writeLibraryCourse } from "../library/write-course";
import { PAID_ON_TIME, paidOnTimeCourse } from "./company-course";

const LANGUAGE = "en";
const SLUG = "marlowick";
const WEBSITE = "https://marlowick.example";

const TEAM = [
  {
    email: "company-owner@zoonk.test",
    name: "Ines Calder",
    role: "owner",
    username: "ines_calder",
  },
  {
    email: "company-member@zoonk.test",
    name: "Tomas Reed",
    role: "member",
    username: "tomas_reed",
  },
] as const;

/** Levels and words only, as a page's writer returns them: core draws the piece. */
const EXPLORER = {
  bars: [
    { label: "Money in your account", levels: [90, 55, 20] },
    { label: "Time spent chasing", levels: [10, 45, 85] },
  ],
  control: {
    label: "You send the invoice",
    stops: ["The same day", "A week later", "At month end"],
  },
  says: [
    "Your customer remembers the job and pays.",
    "It lands among other bills and waits its turn.",
    "Your customer has moved on, so you chase it.",
  ],
  start: 1,
  subject: "What happens next",
  title: "See what waiting does to an invoice",
};

function companyId(row: string): string {
  return seedId(`company:${SLUG}:${row}`);
}

async function writeOrganization(prisma: TransactionClient): Promise<string> {
  const data = {
    description: "Marlowick makes invoicing software for people who work for themselves.",
    domain: "marlowick.example",
    name: "Marlowick",
    website: WEBSITE,
  };

  const { id } = await prisma.orm.public.Organization.upsert({
    conflictOn: ["slug"],
    create: { ...data, id: companyId("organization"), slug: SLUG },
    update: data,
  });

  return id;
}

async function writeTeam(prisma: TransactionClient, organizationId: string): Promise<void> {
  await Promise.all(
    TEAM.map(async ({ email, name, role, username }) => {
      const person = { emailVerified: true, name, role: "member", username };

      const user = await prisma.orm.public.User.upsert({
        conflictOn: ["email"],
        create: { ...person, email },
        update: person,
      });

      const id = companyId(`member:${email}`);
      await seedAccounts(prisma, { [email]: user });

      await prisma.orm.public.Member.upsert({
        create: { id, organizationId, role, userId: user.id },
        update: { role },
      });
    }),
  );
}

/** This month's, so writing it again within the month keeps the running bill's period. */
async function writeSubscription({
  now,
  organizationId,
  prisma,
}: {
  now: Date;
  organizationId: string;
  prisma: TransactionClient;
}): Promise<void> {
  const id = companyId("subscription");

  const data = {
    periodEnd: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)),
    periodStart: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)),
    plan: "company",
    provider: "stripe" as const,
    referenceId: organizationId,
    status: "active",
  };

  await prisma.orm.public.Subscription.upsert({ create: { id, ...data }, update: data });
}

async function writeProduct(prisma: TransactionClient, organizationId: string): Promise<string> {
  const id = companyId("product");
  const name = "Marlowick Invoices";

  const data = {
    customersKnow: "They already do paid work for customers and send bills by hand.",
    description: "Marlowick Invoices sends invoices and reminds customers before they’re due.",
    name,
    normalizedName: "marlowickinvoices",
    organizationId,
    slug: "marlowick-invoices",
    website: `${WEBSITE}/invoices`,
    ...SEED_PROVENANCE,
  };

  await prisma.orm.public.Product.upsert({ create: { id, ...data }, update: data });
  return id;
}

async function writePage({
  organizationId,
  prisma,
  productId,
}: {
  organizationId: string;
  prisma: TransactionClient;
  productId: string;
}): Promise<void> {
  const site = {
    claimProof: "dns" as const,
    claimedAt: new Date("2026-12-01T00:00:00.000Z"),
    color: "#1f6f5c",
    languages: [LANGUAGE],
    paysJobPrep: true,
    removedAt: null,
    siteKind: "business",
    state: "ready" as const,
  };

  const page = {
    example: "get paid by my customers on time",
    explorer: EXPLORER,
    productLines: [{ line: "Sends the invoice and reminds your customer for you.", productId }],
    question: "What’s keeping you from getting paid?",
    ...SEED_PROVENANCE,
  };

  await Promise.all([
    prisma.orm.public.BrandSite.upsert({
      conflictOn: ["organizationId"],
      create: { ...site, organizationId, previewKey: companyId("preview") },
      update: site,
    }),
    prisma.orm.public.BrandPage.upsert({
      conflictOn: ["organizationId", "language"],
      create: { ...page, language: LANGUAGE, organizationId },
      update: page,
    }),
  ]);
}

async function writeProblem({
  organizationId,
  prisma,
  productId,
}: {
  organizationId: string;
  prisma: TransactionClient;
  productId: string;
}): Promise<void> {
  const id = companyId("problem");

  // The chapter's key is how core finds a problem's answer (`getAnswerChapterKey`).
  await writeLibraryCourse({
    company: { chapterKey: `brand-answer:problem:${id}`, organizationId },
    course: paidOnTimeCourse,
    organizationId,
    prisma,
  });

  const data = {
    ...PAID_ON_TIME,
    answerable: true,
    courseId: libraryIds.course(paidOnTimeCourse.key, LANGUAGE),
    identityKey: normalizeString(PAID_ON_TIME.title),
    language: LANGUAGE,
    organizationId,
    starterPosition: 0,
    // The dashboard lists what someone asked or a support ticket brought.
    ticketCount: 12,
    ...SEED_PROVENANCE,
  };

  await prisma.orm.public.BrandProblem.upsert({ create: { id, ...data }, update: data });

  const product = { line: "It reminds your customer before the invoice is due.", position: 0 };

  await prisma.orm.public.BrandProblemProduct.upsert({
    conflictOn: ["problemId", "productId"],
    create: { ...product, problemId: id, productId },
    update: product,
  });
}

async function writeOpening(prisma: TransactionClient, organizationId: string): Promise<void> {
  const slug = "customer-support-specialist";

  const data = {
    applicantsKnow: "They have answered customers in writing before.",
    applyUrl: `${WEBSITE}/jobs/${slug}`,
    asks: {
      [LANGUAGE]: [
        "Answer customers by email and chat, in plain words",
        "Find out why an invoice wasn’t paid",
        "Tell the product team what customers keep asking for",
      ],
    },
    place: "Remote",
    status: "open" as const,
    team: "Support",
    title: "Customer support specialist",
    ...SEED_PROVENANCE,
  };

  await prisma.orm.public.BrandOpening.upsert({
    conflictOn: ["organizationId", "slug"],
    create: { ...data, organizationId, slug },
    update: data,
  });
}

/** An invented company, claimed and subscribed, with one of each thing its page and dashboard show. */
export async function writeSeedCompany(
  prisma: TransactionClient,
  { now }: { now: Date },
): Promise<void> {
  const organizationId = await writeOrganization(prisma);
  const productId = await writeProduct(prisma, organizationId);

  await Promise.all([
    writeTeam(prisma, organizationId),
    writeSubscription({ now, organizationId, prisma }),
    writePage({ organizationId, prisma, productId }),
    writeProblem({ organizationId, prisma, productId }),
    writeOpening(prisma, organizationId),
  ]);
}
