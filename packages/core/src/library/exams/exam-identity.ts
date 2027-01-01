import "server-only";
import { type Exam, type TransactionClient, db } from "@zoonk/db";
import { ANY_COUNTRY } from "@zoonk/utils/countries";
import { normalizeIdentityText, scopeIdentityKey } from "@zoonk/utils/identity-key";
import { examEditionSchema } from "./blueprint-contract";
import { type ExamReading, WITH_EXAM, toExamReading } from "./exam-reading";

/** Which reading a run is for: the exam, and the job, phase or paper of it. */
export type ExamIdentity = {
  board: string | null;
  country: string;
  examId: string;
  language: string;
  name: string;
  ownerId: string | null;
  role: string | null;
};

/** An exam's key never says which job, phase or paper: those are its readings. */
export function buildExamIdentityKey({
  country,
  name,
  ownerId,
}: Pick<Exam, "name" | "ownerId"> & { country: string | null }): string {
  return scopeIdentityKey({
    key: `${country ?? ANY_COUNTRY}:${normalizeIdentityText(name)}`,
    ownerId,
  });
}

export function buildRoleKey(role: string | null): string {
  return normalizeIdentityText(role ?? "");
}

export function findExamReading(
  { examId, language, role }: Pick<ExamIdentity, "examId" | "language" | "role">,
  client: TransactionClient = db,
): Promise<ExamReading | null> {
  return client.query.examBlueprints
    .findFirst({ where: { examId, language, roleKey: buildRoleKey(role) }, with: WITH_EXAM })
    .then((row) => (row ? toExamReading(row) : null));
}

export function toReadingIdentity(reading: ExamReading): ExamIdentity {
  const { board, country, examId, language, name, ownerId, role } = reading;
  return { board, country, examId, language, name, ownerId, role };
}

export async function findSharedReading(
  examBlueprintId: string,
  client: TransactionClient = db,
): Promise<ExamReading | null> {
  const row = await client.query.examBlueprints.findFirst({
    where: { id: examBlueprintId, visibility: "public" },
    with: WITH_EXAM,
  });

  return row ? toExamReading(row) : null;
}

export async function getSharedExamIdentity(examBlueprintId: string): Promise<ExamIdentity | null> {
  const reading = await findSharedReading(examBlueprintId);
  return reading && toReadingIdentity(reading);
}

/** The official document it was read from, on its own site. */
export function readNoticeUrl({ edition }: Pick<ExamReading, "edition">): string | null {
  return examEditionSchema.safeParse(edition).data?.noticeUrl ?? null;
}

/** `sourceIds` are the notice, then the corrections and annexes its last reading read with it. */
export async function getSharedExamNotice(
  examBlueprintId: string,
): Promise<{ identity: ExamIdentity; sourceIds: string[] } | null> {
  const reading = await findSharedReading(examBlueprintId);

  if (!reading?.sourceId) {
    return null;
  }

  const read = examEditionSchema.safeParse(reading.edition).data?.sourceIds ?? [];

  return {
    identity: toReadingIdentity(reading),
    sourceIds: [...new Set([reading.sourceId, ...read])],
  };
}
