import "server-only";
import {
  type ExamDescription,
  decideExamIdentity,
} from "@zoonk/ai/tasks/research/exam-identity-decision";
import { type Exam, type TransactionClient, asc, db } from "@zoonk/db";
import { isSameLanguage } from "@zoonk/utils/languages";
import { isCurrentEdition } from "./blueprint-reading";
import { buildRoleKey, findSharedReading } from "./exam-identity";
import { isReadForJob } from "./exam-job";
import { type ExamReading, WITH_EXAM, toExamReading } from "./exam-reading";
import { type ExamCandidate } from "./find-exam";
import { toLearnerBlueprint } from "./words/learner-exam";

type ReadingChoice = {
  /** In order: the first one the exam is read in. */
  languages: readonly string[];
  /** The reading a goal is on. Onboarding drew its screens from it, so it's kept while it's current. */
  linkedBlueprintId?: string | null;
};

/** One exam read in two languages has the same jobs twice. */
function pickCopy({
  copies,
  languages,
  linkedBlueprintId,
}: ReadingChoice & { copies: readonly ExamReading[] }): ExamReading[] {
  const linked = copies.find(({ id }) => id === linkedBlueprintId);

  if (linked && isCurrentEdition({ blueprint: linked, now: new Date() })) {
    return [linked];
  }

  const spoken = languages.flatMap((learnerLanguage) =>
    copies.filter((copy) => isSameLanguage({ learnerLanguage, targetLanguage: copy.language })),
  );

  return [...spoken, ...copies].slice(0, 1);
}

/** What the exam's notices were read for: each of its jobs, phases or papers once, oldest first. */
export async function listExamReadings(
  { examId, ...choice }: ReadingChoice & { examId: string },
  client: TransactionClient = db,
): Promise<ExamReading[]> {
  const rows = await client.query.examBlueprints.findMany({
    orderBy: (row) => [asc(row.createdAt), asc(row.id)],
    where: { examId },
    with: WITH_EXAM,
  });

  const byRole = Map.groupBy(
    rows.map((row) => toExamReading(row)),
    (reading) => reading.roleKey,
  );

  return [...byRole.values()].flatMap((copies) => pickCopy({ copies, ...choice }));
}

/** Who names no job, phase or paper takes what the whole notice was read for, or the exam's only one. */
function findUnnamedReading(readings: readonly ExamReading[]): ExamReading | null {
  const [only, ...others] = readings;
  const whole = readings.find(({ roleKey }) => roleKey === buildRoleKey(null));
  return whole ?? (others.length === 0 ? (only ?? null) : null);
}

/**
 * The exam's reading for a job, phase or paper, or the ones a model decides between. Nobody who named
 * one gets the reading of a whole notice, which says nothing of whose it is.
 */
export async function searchExamJob({
  exam: { country, id, name, ownerId },
  role,
  ...choice
}: ReadingChoice & {
  exam: Pick<Exam, "country" | "id" | "name" | "ownerId">;
  role: string | null;
}): Promise<{
  candidates: ExamCandidate[];
  reading: ExamReading | null;
  request: ExamDescription;
}> {
  const readings = await listExamReadings({ examId: id, ...choice });
  const request = { board: null, country, name, role };

  if (role === null) {
    return { candidates: [], reading: findUnnamedReading(readings), request };
  }

  const same = readings.find((reading) => reading.roleKey === buildRoleKey(role)) ?? null;

  // A learner's own exam is never described to the model that compares shared ones.
  if (same || ownerId) {
    return { candidates: [], reading: same, request };
  }

  const [language = ""] = choice.languages;

  const read = await Promise.all(
    readings.map(async (reading) =>
      isReadForJob({
        job: role,
        reading: await toLearnerBlueprint({ blueprint: reading, language }),
      }),
    ),
  );

  const reading = readings.find((_reading, index) => read[index]) ?? null;

  const candidates = reading
    ? []
    : readings.flatMap((other) =>
        other.role ? [{ ...request, id: other.id, role: other.role }] : [],
      );

  return { candidates, reading, request };
}

/** Internal workflow bridge. The exam's stored reading for a job, phase or paper of it. */
export async function findExamJob(
  input: Parameters<typeof searchExamJob>[0],
): Promise<ExamReading | null> {
  const { candidates, reading, request } = await searchExamJob(input);

  const match = candidates.length > 0 ? await decideExamIdentity({ candidates, request }) : null;

  return match ? findSharedReading(match.id) : reading;
}
