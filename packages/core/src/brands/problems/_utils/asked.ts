import "server-only";
import { type Filter, type TransactionClient, and, prisma } from "@zoonk/db";
import { type LibraryProvenance } from "../../../library/_utils/library-rows";
import { offersLanguage } from "../../_utils/offers-language";
import { type AnswerTarget } from "../brand-request-contract";
import { isAnsweredProblem, isOfferedProduct } from "./answered-problem";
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
const isCultureDocument: Filter<"BrandDocument"> = (document) =>
  and(
    document.archivedAt.isNull(),
    document.audience.eq("public"),
    document.sources.some((read) =>
      read.source.some((source) =>
        and(source.extractedText.isNotNull(), source.visibility.eq("public")),
      ),
    ),
    document.topic.eq("culture"),
  );

async function readProblem(id: string, db: TransactionClient): Promise<Asked | null> {
  const problem = await db.orm.public.BrandProblem.where((row, tools) =>
    and(
      isAnsweredProblem(row, tools),
      row.id.eq(id),
      row.organization.some((organization) =>
        organization.brandSite.some((brandSite) => brandSite.removedAt.isNull()),
      ),
    ),
  )
    .include("products", (products) =>
      products.where(isOfferedProduct).orderBy((product) => product.position.asc()),
    )
    .first();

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

/** A need only this person has: its course is private and theirs. */
async function readPersonalRequest(id: string, db: TransactionClient): Promise<Asked | null> {
  const draft = await db.orm.public.OnboardingDraft.where((row) =>
    and(
      row.id.eq(id),
      row.organization.some((organization) =>
        organization.brandSite.some((brandSite) => brandSite.removedAt.isNull()),
      ),
    ),
  ).first();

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
function publicCompany(language: string): Filter<"Organization"> {
  return (company) =>
    company.brandSite.some((site, tools) =>
      and(
        site.claimedAt.isNotNull(),
        site.removedAt.isNull(),
        offersLanguage(language)(site, tools),
      ),
    );
}

async function readOpening(
  { id, language }: { id: string; language: string },
  db: TransactionClient,
): Promise<Asked | null> {
  const opening = await db.orm.public.BrandOpening.where((row) =>
    and(row.id.eq(id), row.organization.some(publicCompany(language))),
  ).first();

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
  const company = await db.orm.public.Organization.where(publicCompany(language))
    .where((row) => and(row.brandDocuments.some(isCultureDocument), row.id.eq(id)))
    .first();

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
  const course = await db.orm.public.Course.where((row) =>
    and(
      row.archivedAt.isNull(),
      row.id.eq(id),
      row.organization.some((organization) =>
        organization.brandSite.some((brandSite) => brandSite.removedAt.isNull()),
      ),
      row.userId.isNull(),
      row.visibility.eq("private"),
    ),
  ).first();

  return course?.organizationId
    ? {
        language: course.language,
        need: toNeed(course.title),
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
