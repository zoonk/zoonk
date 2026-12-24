import { normalizeString } from "@zoonk/utils/string";
import { type PrismaClient } from "../../../generated/prisma/client";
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

async function writeOrganization(prisma: PrismaClient): Promise<string> {
  const data = {
    description: "Marlowick makes invoicing software for people who work for themselves.",
    domain: "marlowick.example",
    name: "Marlowick",
    website: WEBSITE,
  };

  const { id } = await prisma.organization.upsert({
    create: { ...data, id: companyId("organization"), slug: SLUG },
    update: data,
    where: { slug: SLUG },
  });

  return id;
}

async function writeTeam(prisma: PrismaClient, organizationId: string): Promise<void> {
  await Promise.all(
    TEAM.map(async ({ email, name, role, username }) => {
      const person = { emailVerified: true, name, role: "member", username };

      const user = await prisma.user.upsert({
        create: { ...person, email },
        update: person,
        where: { email },
      });

      const id = companyId(`member:${email}`);
      await seedAccounts(prisma, { [email]: user });

      await prisma.member.upsert({
        create: { id, organizationId, role, userId: user.id },
        update: { role },
        where: { id },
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
  prisma: PrismaClient;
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

  await prisma.subscription.upsert({ create: { id, ...data }, update: data, where: { id } });
}

/** The website the page was made from. The migration can have written one before this seed ran again. */
async function writeWebsite(prisma: PrismaClient, organizationId: string): Promise<string> {
  const main = await prisma.brandDocument.findFirst({ where: { isMain: true, organizationId } });

  if (main) {
    return main.id;
  }

  const { id } = await prisma.brandDocument.create({
    data: {
      id: companyId("website"),
      isMain: true,
      organizationId,
      origin: "site",
      state: "ready",
      title: new URL(WEBSITE).hostname,
      url: WEBSITE,
    },
  });

  return id;
}

async function writeProduct(prisma: PrismaClient, organizationId: string): Promise<string> {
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
    websiteDocumentId: await writeWebsite(prisma, organizationId),
    ...SEED_PROVENANCE,
  };

  await prisma.product.upsert({ create: { id, ...data }, update: data, where: { id } });
  return id;
}

async function writePage({
  organizationId,
  prisma,
  productId,
}: {
  organizationId: string;
  prisma: PrismaClient;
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
    prisma.brandSite.upsert({
      create: { ...site, organizationId, previewKey: companyId("preview") },
      update: site,
      where: { organizationId },
    }),
    prisma.brandPage.upsert({
      create: { ...page, language: LANGUAGE, organizationId },
      update: page,
      where: { organizationLanguage: { language: LANGUAGE, organizationId } },
    }),
  ]);
}

async function writeProblem({
  organizationId,
  prisma,
  productId,
}: {
  organizationId: string;
  prisma: PrismaClient;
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

  await prisma.brandProblem.upsert({ create: { id, ...data }, update: data, where: { id } });

  const product = { line: "It reminds your customer before the invoice is due.", position: 0 };

  await prisma.brandProblemProduct.upsert({
    create: { ...product, problemId: id, productId },
    update: product,
    where: { problemId_productId: { problemId: id, productId } },
  });
}

async function writeOpening(prisma: PrismaClient, organizationId: string): Promise<void> {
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

  await prisma.brandOpening.upsert({
    create: { ...data, organizationId, slug },
    update: data,
    where: { organizationSlug: { organizationId, slug } },
  });
}

/** An invented company, claimed and subscribed, with one of each thing its page and dashboard show. */
export async function writeSeedCompany(
  prisma: PrismaClient,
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
