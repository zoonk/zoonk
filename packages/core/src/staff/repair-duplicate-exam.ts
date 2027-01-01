import "server-only";
import { db, matching, sql, tables } from "@zoonk/db";
import { listExamReadings } from "../library/exams/find-exam-job";
import { joinExams } from "../library/exams/join-exams";
import { findSharedExam } from "../library/exams/manage-exams";
import { getRepairActor } from "./_utils/repair-actor";

type NamedExam = { id: string; jobs: (string | null)[]; name: string };

export type DuplicateExamRepair =
  | { status: "forbidden" | "missingScope" | "notFound" | "sameExam" | "unauthorized" }
  | {
      copy: NamedExam;
      kept: NamedExam;
      /** Whose goals are on the copy. */
      learners: number;
      /** Jobs both have: the kept exam's reading stays, and the copy's learners study it. */
      sharedJobs: (string | null)[];
      status: "merged" | "preview";
    };

async function countLearners(examId: string): Promise<number> {
  const [row] = await db
    .select({ learners: sql`count(DISTINCT ${tables.goals.userId})`.mapWith(Number) })
    .from(tables.goals)
    .where(matching.goals({ examId }));

  return row?.learners ?? 0;
}

/**
 * One exam stored under two names becomes one, as Admin's "Merge into another exam" does. A preview
 * says what each has and changes nothing; applying needs the repair scope, which stands for the
 * passkey Admin asks.
 */
export async function repairDuplicateExam({
  apply,
  copyId,
  keptId,
}: {
  apply: boolean;
  copyId: string;
  keptId: string;
}): Promise<DuplicateExamRepair> {
  const { actor, audit } = await getRepairActor({
    apply,
    event: "staff.duplicate-exam-repair",
    target: { copyId, keptId },
  });

  if (actor.status !== "ready") {
    audit({ status: actor.status });
    return { status: actor.status };
  }

  const [copy, kept] = await Promise.all([findSharedExam(copyId), findSharedExam(keptId)]);

  if (!copy || !kept || copy.id === kept.id) {
    const status = copy && kept ? "sameExam" : "notFound";
    audit({ status });
    return { status };
  }

  const [copyReadings, keptReadings, learners] = await Promise.all([
    listExamReadings({ examId: copy.id, languages: [copy.language] }),
    listExamReadings({ examId: kept.id, languages: [copy.language] }),
    countLearners(copy.id),
  ]);

  const keptJobs = new Set(keptReadings.map(({ roleKey }) => roleKey));

  const found = {
    copy: { id: copy.id, jobs: copyReadings.map(({ role }) => role), name: copy.name },
    kept: { id: kept.id, jobs: keptReadings.map(({ role }) => role), name: kept.name },
    learners,
    sharedJobs: copyReadings.filter(({ roleKey }) => keptJobs.has(roleKey)).map(({ role }) => role),
  };

  if (!apply) {
    audit({ status: "preview" });
    return { ...found, status: "preview" };
  }

  const written = await joinExams({ fromId: copy.id, intoId: kept.id });

  if (!written) {
    audit({ status: "notFound" });
    return { status: "notFound" };
  }

  audit({ learners: written.learners, status: "merged" });
  return { ...found, learners: written.learners, status: "merged" };
}
