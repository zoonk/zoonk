import "server-only";
import { db, sql } from "@zoonk/db";
import { findFullCompanies } from "../../brands/billing/full-bills";
import { hasLivePlan } from "../has-live-plan";
import { type TeamsJob } from "../jobs";
import { isGoing, readBrief } from "../trainings/brief";

type LanguageJob = Extract<TeamsJob, { job: "writeLanguage" }>;

/**
 * Internal, for the hourly bills run: each language whose run ended with lessons its company's bill had no room for, or
 * died as it went on with them. It waits until the company pays and has room, and while somebody works on it.
 */
export async function listLanguagesToWrite(): Promise<LanguageJob[]> {
  const trainings = await db.query.teamsTrainings.findMany({
    columns: { brief: true, organizationId: true },
    orderBy: { id: "asc" },
    where: { RAW: (row) => sql`${row.brief} -> 'waits' <> '[]'::jsonb`, state: { ne: "retired" } },
  });

  const companies = [...new Set(trainings.map(({ organizationId }) => organizationId))];

  const [full, paying] = await Promise.all([
    findFullCompanies(companies),
    Promise.all(companies.map((id) => hasLivePlan(id))).then(
      (live) => new Set(companies.filter((_, index) => live[index])),
    ),
  ]);

  return trainings
    .filter(({ organizationId }) => paying.has(organizationId) && !full.has(organizationId))
    .flatMap(({ brief: saved, organizationId }) => {
      const brief = readBrief(saved);

      return brief.waits
        .filter(({ courseId }) => !isGoing(brief, courseId))
        .map((wait) => ({
          ...wait,
          isResumed: true,
          job: "writeLanguage" as const,
          payer: { kind: "company" as const, organizationId },
        }));
    });
}
