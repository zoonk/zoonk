import "server-only";
import { type Filter, type TransactionClient, db } from "@zoonk/db";
import { readTrainingNeed } from "../../../teams/trainings/training-need";
import { type CourseTarget } from "../course-target";

export type CourseBrief = {
  language: string;
  need: { summary: string; title: string };
  organizationId: string;
  /** The company, when only its team reads the course. */
  teamId: string | null;
};

const CULTURE_DOCUMENT = {
  archivedAt: { isNull: true },
  audience: "public",
  sources: { source: { extractedText: { isNotNull: true }, visibility: "public" } },
  topic: "culture",
} satisfies Filter<"brandDocuments">;

function toNeed(title: string) {
  return { summary: title, title };
}

function publicCompany(language: string) {
  return {
    brandSite: {
      claimedAt: { isNotNull: true },
      languages: { arrayContains: [language] },
      removedAt: { isNull: true },
      state: "ready",
    },
  } satisfies Filter<"organizations">;
}

type InLanguage = { id: string; language: string };

async function readOpening(
  { id, language }: InLanguage,
  client: TransactionClient,
): Promise<CourseBrief | null> {
  const opening = await client.query.brandOpenings.findFirst({
    where: { id, organization: publicCompany(language) },
  });

  return opening
    ? {
        language,
        need: toNeed(opening.title),
        organizationId: opening.organizationId,
        teamId: null,
      }
    : null;
}

/** Null when the company published nothing about how it works, so a job's path has no such lessons. */
async function readCulture(
  { id, language }: InLanguage,
  client: TransactionClient,
): Promise<CourseBrief | null> {
  const company = await client.query.organizations.findFirst({
    where: { ...publicCompany(language), brandDocuments: CULTURE_DOCUMENT, id },
  });

  return company
    ? { language, need: toNeed(company.name), organizationId: company.id, teamId: null }
    : null;
}

/** Its name is what the team asked for, kept on the course so no list of what customers ask has it. */
async function readTeamCourse(id: string, client: TransactionClient): Promise<CourseBrief | null> {
  const course = await client.query.courses.findFirst({
    where: {
      archivedAt: { isNull: true },
      id,
      organization: { OR: [{ kind: "teams" }, { brandSite: { removedAt: { isNull: true } } }] },
      userId: { isNull: true },
      visibility: "private",
    },
    with: { organization: { columns: { kind: true } } },
  });

  return course?.organizationId
    ? {
        language: course.language,
        need:
          course.organization?.kind === "teams"
            ? await readTrainingNeed(client, { ...course, organizationId: course.organizationId })
            : toNeed(course.title),
        organizationId: course.organizationId,
        teamId: course.organizationId,
      }
    : null;
}

/** Null when nothing asks for it, or its company's page was taken down, so nothing new is written. */
export function readBrief(
  target: CourseTarget,
  client: TransactionClient = db,
): Promise<CourseBrief | null> {
  switch (target.kind) {
    case "culture":
      return readCulture(target, client);
    case "opening":
      return readOpening(target, client);
    case "team":
      return readTeamCourse(target.id, client);
    default:
      return target satisfies never;
  }
}
