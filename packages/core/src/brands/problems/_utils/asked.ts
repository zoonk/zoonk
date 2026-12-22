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

/**
 * What a course answers, in the words everyone who needs it shares; null when nothing
 * asks it, or its company's page was taken down, so nothing new is written for it.
 */
export function readAsked(
  target: AnswerTarget,
  db: TransactionClient = prisma,
): Promise<Asked | null> {
  return target.kind === "problem"
    ? readProblem(target.id, db)
    : readPersonalRequest(target.id, db);
}
