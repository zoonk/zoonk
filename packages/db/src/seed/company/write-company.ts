import { normalizeString } from "@zoonk/utils/string";
import { OpeningSection } from "../../enums";
import { type TransactionClient, eq, foundRow, tables } from "../../index";
import { type Localized, SEED_LANGUAGES, t } from "../_utils/localize";
import { SEED_PROVENANCE } from "../_utils/provenance";
import { seedId } from "../_utils/seed-id";
import { seedAccounts } from "../accounts";
import { libraryIds } from "../library/library-ids";
import { writeLibraryCourse } from "../library/write-course";
import { writeLessonPictures } from "../library/write-lesson-pictures";
import { writeSeedPeople } from "../people/write-people";
import { writeAcademy } from "./company-academy";
import { PAID_ON_TIME, paidOnTimeCourse } from "./company-course";
import { writeCompanyLessons } from "./company-lessons";
import { writeCompanyNumbers } from "./company-numbers";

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

function companyId(row: string): string {
  return seedId(`company:${SLUG}:${row}`);
}

async function writeOrganization(db: TransactionClient): Promise<string> {
  const data = {
    description: "Marlowick makes invoicing software for people who work for themselves.",
    domain: "marlowick.example",
    links: [
      "https://www.linkedin.com/company/marlowick",
      "https://www.instagram.com/marlowick",
      "https://www.youtube.com/@marlowick",
    ],
    name: "Marlowick",
    website: WEBSITE,
  };

  const { id } = foundRow(
    await db
      .insert(tables.organizations)
      .values({ ...data, id: companyId("organization"), slug: SLUG })
      .onConflictDoUpdate({ set: data, target: tables.organizations.slug })
      .returning(),
  );

  return id;
}

async function writeTeam(db: TransactionClient, organizationId: string): Promise<void> {
  await Promise.all(
    TEAM.map(async ({ email, name, role, username }) => {
      const person = { emailVerified: true, name, role: "member", username };

      const user = foundRow(
        await db
          .insert(tables.users)
          .values({ ...person, email })
          .onConflictDoUpdate({ set: person, target: tables.users.email })
          .returning(),
      );

      const id = companyId(`member:${email}`);
      await seedAccounts(db, { [email]: user });

      await db
        .insert(tables.members)
        .values({ id, organizationId, role, userId: user.id })
        .onConflictDoUpdate({ set: { role }, target: tables.members.id });
    }),
  );
}

/** This month's, so writing it again within the month keeps the running bill's period. */
async function writeSubscription({
  now,
  organizationId,
  db,
}: {
  now: Date;
  organizationId: string;
  db: TransactionClient;
}): Promise<void> {
  const id = companyId("subscription");

  const data = {
    // Invented, as every price in the seed.
    aiPriceMicros: 2_000_000,
    periodEnd: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)),
    periodStart: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)),
    plan: "company",
    provider: "stripe" as const,
    referenceId: organizationId,
    status: "active",
  };

  await db
    .insert(tables.subscriptions)
    .values({ id, ...data })
    .onConflictDoUpdate({ set: data, target: tables.subscriptions.id });
}

/** The website the page was made from. The migration can have written one before this seed ran again. */
async function writeWebsite(db: TransactionClient, organizationId: string): Promise<string> {
  const main = await db.query.brandDocuments.findFirst({ where: { isMain: true, organizationId } });

  if (main) {
    return main.id;
  }

  const { id } = foundRow(
    await db
      .insert(tables.brandDocuments)
      .values({
        id: companyId("website"),
        isMain: true,
        organizationId,
        origin: "site",
        state: "ready",
        title: new URL(WEBSITE).hostname,
        url: WEBSITE,
      })
      .returning(),
  );

  return id;
}

async function writeProduct(db: TransactionClient, organizationId: string): Promise<string> {
  const id = companyId("product");
  const name = "Marlowick Invoices";

  const data = {
    customersKnow: "They already do paid work for customers and send bills by hand.",
    description: "Marlowick Invoices sends invoices and reminds customers before they’re due.",
    name,
    normalizedName: "marlowickinvoices",
    organizationId,
    position: 0,
    slug: "marlowick-invoices",
    website: `${WEBSITE}/invoices`,
    websiteDocumentId: await writeWebsite(db, organizationId),
    ...SEED_PROVENANCE,
  };

  await db
    .insert(tables.products)
    .values({ id, ...data })
    .onConflictDoUpdate({ set: data, target: tables.products.id });

  const about = t(
    "Write an invoice from a job you finished, send it from your phone and see when your customer opens it. It reminds them before the day it’s due, so you don’t have to.",
    "Crie uma fatura a partir de um trabalho pronto, envie pelo celular e veja quando seu cliente abrir. Ele recebe um lembrete antes do vencimento, sem você precisar cobrar.",
  );

  const line = t(
    "Sends the invoice and reminds your customer for you.",
    "Envia a fatura e lembra seu cliente por você.",
  );

  await Promise.all(
    SEED_LANGUAGES.map((language) => {
      const words = { about: about.in(language), line: line.in(language) };

      return db
        .insert(tables.productWords)
        .values({ ...words, language, productId: id })
        .onConflictDoUpdate({
          set: words,
          target: [tables.productWords.productId, tables.productWords.language],
        });
    }),
  );

  return id;
}

async function writePage(db: TransactionClient, organizationId: string): Promise<void> {
  const site = {
    claimProof: "dns" as const,
    claimedAt: new Date("2026-12-01T00:00:00.000Z"),
    color: "#1f6f5c",
    languages: [...SEED_LANGUAGES],
    paysJobPrep: true,
    removedAt: null,
    siteKind: "business",
    state: "ready" as const,
  };

  const example = t("get paid by my customers on time", "receber dos meus clientes em dia");

  const line = t(
    "Invoices for people who work for themselves, and how to get them paid.",
    "Faturas para quem trabalha por conta própria, e como receber por elas.",
  );

  await Promise.all([
    db
      .insert(tables.brandSites)
      .values({ ...site, organizationId, previewKey: companyId("preview") })
      .onConflictDoUpdate({ set: site, target: tables.brandSites.organizationId }),
    ...SEED_LANGUAGES.map((language) => {
      const page = { example: example.in(language), line: line.in(language), ...SEED_PROVENANCE };

      return db
        .insert(tables.brandPages)
        .values({ ...page, language, organizationId })
        .onConflictDoUpdate({
          set: page,
          target: [tables.brandPages.organizationId, tables.brandPages.language],
        });
    }),
  ]);
}

async function writeProblem({
  organizationId,
  db,
  now,
  productId,
}: {
  organizationId: string;
  db: TransactionClient;
  now: Date;
  productId: string;
}): Promise<void> {
  const id = companyId("problem");

  // The chapter's key is how core finds a problem's answer (`getAnswerChapterKey`).
  await writeLibraryCourse({
    company: { chapterKey: `brand-answer:problem:${id}`, organizationId },
    course: paidOnTimeCourse,
    db,
    organizationId,
    pictureIds: await writeLessonPictures({ courses: [paidOnTimeCourse], db }),
  });

  const data = {
    ...PAID_ON_TIME,
    courseId: libraryIds.course(paidOnTimeCourse.key, LANGUAGE),
    identityKey: normalizeString(PAID_ON_TIME.title),
    language: LANGUAGE,
    organizationId,
    // The dashboard lists what someone asked or a support ticket brought.
    ticketCount: 12,
    ...SEED_PROVENANCE,
  };

  await db
    .insert(tables.brandProblems)
    .values({ id, ...data })
    .onConflictDoUpdate({ set: data, target: tables.brandProblems.id });

  const product = { line: "It reminds your customer before the invoice is due.", position: 0 };

  await db
    .insert(tables.brandProblemProducts)
    .values({ ...product, problemId: id, productId })
    .onConflictDoUpdate({
      set: product,
      target: [tables.brandProblemProducts.problemId, tables.brandProblemProducts.productId],
    });

  await writeAcademy({ companyId, db, leadId: data.courseId, organizationId, productId });
  await writeCompanyNumbers(db, { companyId, courseId: data.courseId, now, organizationId });
}

/** As the company posted it, and as it reads to someone who uses Zoonk in Portuguese. */
const OPENING_LINES = {
  about: [
    t(
      "Small businesses write to us when an invoice worries them. You’re the person who answers, finds out what happened and leaves them calmer than they came.",
      "Pequenos negócios escrevem para a gente quando uma fatura preocupa. É você quem responde, descobre o que aconteceu e deixa a pessoa mais tranquila do que chegou.",
    ),
  ],
  asks: [
    t("You have answered customers in writing before", "Você já atendeu clientes por escrito"),
    t(
      "Clear, friendly writing, even when someone is upset",
      "Escrita clara e simpática, mesmo quando a pessoa está irritada",
    ),
    t("2 years in support or in accounting", "2 anos em atendimento ou em contabilidade"),
    t("You find your way around a spreadsheet", "Você se vira bem com planilhas"),
  ],
  company: [
    t(
      "Marlowick makes invoicing software for people who work for themselves. We’re 24 people in Lisbon and Porto.",
      "A Marlowick faz um sistema de faturas para quem trabalha por conta própria. Somos 24 pessoas em Lisboa e no Porto.",
    ),
  ],
  does: [
    t(
      "Answer customers by email and chat, in plain words",
      "Responder clientes por e-mail e chat, em palavras simples",
    ),
    t("Find out why an invoice wasn’t paid", "Descobrir por que uma fatura não foi paga"),
    t(
      "Tell the product team what customers keep asking for",
      "Contar para a equipe de produto o que os clientes mais pedem",
    ),
  ],
  offers: [
    t("25 days of vacation", "25 dias de férias"),
    t("A laptop and a desk at home", "Um notebook e uma mesa em casa"),
  ],
  plus: [t("A second language", "Um segundo idioma")],
  steps: [
    t("Send us a page about you", "Envie uma página sobre você"),
    t("A call with the support team", "Uma conversa com a equipe de atendimento"),
    t("Our answer within a week", "Nossa resposta em até uma semana"),
  ],
} satisfies Record<OpeningSection, Localized[]>;

async function writeOpening(
  db: TransactionClient,
  { now, organizationId }: { now: Date; organizationId: string },
): Promise<void> {
  const slug = "customer-support-specialist";

  const data = {
    applicantsKnow: "They have answered customers in writing before.",
    applyUrl: `${WEBSITE}/jobs/${slug}`,
    employment: "fullTime" as const,
    language: LANGUAGE,
    payCurrency: "EUR",
    payMax: 42_000,
    payMin: 36_000,
    payPeriod: "year" as const,
    place: "Lisbon, Portugal",
    postedOn: now.toISOString().slice(0, 10),
    status: "open" as const,
    team: "Support",
    title: "Customer support specialist",
    workMode: "hybrid" as const,
    ...SEED_PROVENANCE,
  };

  const { id: openingId } = foundRow(
    await db
      .insert(tables.brandOpenings)
      .values({ ...data, organizationId, slug })
      .onConflictDoUpdate({
        set: data,
        target: [tables.brandOpenings.organizationId, tables.brandOpenings.slug],
      })
      .returning(),
  );

  await db.delete(tables.openingLines).where(eq(tables.openingLines.openingId, openingId));

  const lines = Object.values(OpeningSection).flatMap((section) =>
    OPENING_LINES[section].map((_text, position) => ({ position, section })),
  );

  const rows = await db
    .insert(tables.openingLines)
    .values(lines.map((line) => ({ ...line, openingId })))
    .returning();

  await db
    .insert(tables.openingLineWords)
    .values(
      rows.flatMap(({ id, position, section }) =>
        SEED_LANGUAGES.map((language) => ({
          language,
          lineId: id,
          text: OPENING_LINES[section][position ?? 0]?.in(language) ?? "",
        })),
      ),
    );
}

/**
 * An invented company, claimed and subscribed, with one of each thing its page and dashboard show, and
 * invented people, one of whom it confirms worked there.
 */
export async function writeSeedCompany(
  db: TransactionClient,
  { now }: { now: Date },
): Promise<void> {
  const organizationId = await writeOrganization(db);
  const productId = await writeProduct(db, organizationId);

  await Promise.all([
    writeTeam(db, organizationId),
    writeSubscription({ db, now, organizationId }),
    writePage(db, organizationId),
    writeProblem({ db, now, organizationId, productId }),
    writeOpening(db, { now, organizationId }),
    writeSeedPeople(db, { companyId: organizationId, now }),
  ]);

  await writeCompanyLessons({ companyId, db, organizationId, productId });
}
