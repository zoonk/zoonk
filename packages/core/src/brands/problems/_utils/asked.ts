import "server-only";
import { type TransactionClient, prisma } from "@zoonk/db";
import { type LibraryProvenance } from "../../../library/_utils/library-rows";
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
};

/** What the company published about how it works, with something in it to read. */
export const CULTURE_DOCUMENT = {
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
      }
    : null;
}

function toNeed(title: string) {
  return { summary: title, title };
}

/** A company whose page is up, and only in a language it offers. */
function publicCompany(language: string) {
  return { brandSite: { claimedAt: { not: null }, languages: { has: language }, removedAt: null } };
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
    }
  );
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
    case "culture":
      return readCulture(target, db);
    case "opening":
      return readOpening(target, db);
    case "problem":
      return readProblem(target.id, db);
    case "request":
      return readPersonalRequest(target.id, db);
    default:
      return target satisfies never;
  }
}
