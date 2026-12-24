import "server-only";
import { type TransactionClient, prisma } from "@zoonk/db";
import { type LibraryProvenance } from "../../../library/_utils/library-rows";
import { readTrainingNeed } from "../../../teams/trainings/training-need";
import { type AnswerTarget } from "../brand-request-contract";
import { ANSWERED_PROBLEM, OFFERED_PRODUCT } from "./answered-problem";
import { readBrandUnderstanding } from "./read-understanding";

export type Asked = {
  language: string;
  need: { summary: string; title: string };
  organizationId: string;
  /** The one person a private answer is for; null for a problem others share. */
  ownerId: string | null;
  products: { line: string; productId: string }[];
  provenance: LibraryProvenance | null;
  /** The company, when only its team reads the course. */
  teamId: string | null;
};

/** What the company published about how it works, with something in it to read. */
const CULTURE_DOCUMENT = {
  archivedAt: null,
  audience: "public",
  sources: { some: { source: { extractedText: { not: null }, visibility: "public" } } },
  topic: "culture",
} as const;

async function readProblem(id: string, db: TransactionClient): Promise<Asked | null> {
  const problem = await db.brandProblem.findFirst({
    include: { products: { orderBy: { position: "asc" }, where: OFFERED_PRODUCT } },
    where: { ...ANSWERED_PROBLEM, id, organization: { brandSite: { removedAt: null } } },
  });

  if (!problem) {
    return null;
  }

  const { generatedAt, language, model, organizationId, promptVersion, runId } = problem;

  return {
    language,
    need: { summary: problem.summary, title: problem.title },
    organizationId,
    ownerId: null,
    products: problem.products,
    provenance:
      generatedAt && model && promptVersion && runId
        ? { generatedAt, model, promptVersion, runId }
        : null,
    teamId: null,
  };
}

/** One the company hid since is still written for whoever started it. */
async function readAcademyCourse(id: string, db: TransactionClient): Promise<Asked | null> {
  const course = await db.course.findFirst({
    include: {
      academyCourse: { include: { original: { include: { product: true } }, product: true } },
    },
    where: { academyCourse: { isNot: null }, id, organization: { brandSite: { removedAt: null } } },
  });

  if (!course?.organizationId || !course.academyCourse) {
    return null;
  }

  const { line, original, product: own } = course.academyCourse;
  const product = original?.product ?? own;

  return {
    language: course.language,
    need: { summary: line, title: course.title },
    organizationId: course.organizationId,
    ownerId: null,
    products: product ? [{ line: product.description, productId: product.id }] : [],
    provenance: null,
    teamId: null,
  };
}

/** A need only this person has: its course is private and theirs. */
async function readPersonalRequest(id: string, db: TransactionClient): Promise<Asked | null> {
  const draft = await db.onboardingDraft.findFirst({
    where: { id, organization: { brandSite: { removedAt: null } } },
  });

  const understood = readBrandUnderstanding(draft?.understanding);

  return draft?.organizationId && understood?.status === "helps" && understood.isPersonal
    ? {
        language: draft.language,
        need: understood.need,
        organizationId: draft.organizationId,
        ownerId: draft.userId,
        products: understood.products,
        provenance: null,
        teamId: null,
      }
    : null;
}

function toNeed(title: string) {
  return { summary: title, title };
}

/** A company whose page is up, and only in a language it offers. */
function publicCompany(language: string) {
  return {
    brandSite: {
      claimedAt: { not: null },
      languages: { has: language },
      removedAt: null,
      state: "ready" as const,
    },
  };
}

async function readOpening(
  { id, language }: { id: string; language: string },
  db: TransactionClient,
): Promise<Asked | null> {
  const opening = await db.brandOpening.findFirst({
    where: { id, organization: publicCompany(language) },
  });

  return (
    opening && {
      language,
      need: toNeed(opening.title),
      organizationId: opening.organizationId,
      ownerId: null,
      products: [],
      provenance: null,
      teamId: null,
    }
  );
}

/** Null when the company published nothing about how it works, so a job's path has no such lessons. */
async function readCulture(
  { id, language }: { id: string; language: string },
  db: TransactionClient,
): Promise<Asked | null> {
  const company = await db.organization.findFirst({
    where: { ...publicCompany(language), brandDocuments: { some: CULTURE_DOCUMENT }, id },
  });

  return (
    company && {
      language,
      need: toNeed(company.name),
      organizationId: company.id,
      ownerId: null,
      products: [],
      provenance: null,
      teamId: null,
    }
  );
}

/** Its name is what the team asked for, kept on the course so no list of what customers ask has it. */
async function readTeamCourse(id: string, db: TransactionClient): Promise<Asked | null> {
  const course = await db.course.findFirst({
    include: { organization: { select: { kind: true } } },
    where: {
      archivedAt: null,
      id,
      organization: { OR: [{ kind: "teams" }, { brandSite: { removedAt: null } }] },
      userId: null,
      visibility: "private",
    },
  });

  return course?.organizationId
    ? {
        language: course.language,
        need:
          course.organization?.kind === "teams"
            ? await readTrainingNeed(db, { ...course, organizationId: course.organizationId })
            : toNeed(course.title),
        organizationId: course.organizationId,
        ownerId: null,
        products: [],
        provenance: null,
        teamId: course.organizationId,
      }
    : null;
}

/**
 * What a course answers, in the words everyone who needs it shares; null when nothing
 * asks it, or its company's page was taken down, so nothing new is written for it.
 */
export function readAsked(
  target: AnswerTarget,
  db: TransactionClient = prisma,
): Promise<Asked | null> {
  switch (target.kind) {
    case "academy":
      return readAcademyCourse(target.id, db);
    case "culture":
      return readCulture(target, db);
    case "opening":
      return readOpening(target, db);
    case "problem":
      return readProblem(target.id, db);
    case "request":
      return readPersonalRequest(target.id, db);
    case "team":
      return readTeamCourse(target.id, db);
    default:
      return target satisfies never;
  }
}
