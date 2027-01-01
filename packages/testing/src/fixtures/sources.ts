import { randomUUID } from "node:crypto";
import {
  type Exam,
  type ExamBlueprint,
  type GoalSource,
  type LearnerSource,
  type Source,
  type SourceChangeNotice,
  db,
  eq,
  foundRow,
  sql,
  tables,
} from "@zoonk/db";
import { normalizeIdentityText, scopeIdentityKey } from "@zoonk/utils/identity-key";
import { type FixtureAttrs, fixtureProvenance } from "./_utils/fixture-attrs";

export async function sourceFixture(attrs?: FixtureAttrs<Source, "reusePolicy" | "structure">) {
  const key = randomUUID();
  const url = `https://example.test/sources/${key}`;

  return db
    .insert(tables.sources)
    .values({
      contentHash: `test-hash-${key}`,
      fetchedAt: new Date(),
      identityKey: url,
      kind: "official",
      language: "en",
      title: "Test source",
      url,
      ...attrs,
    })
    .returning()
    .then(foundRow);
}

export const DISCIPLINE = "Discipline";
export const MECHANICAL = "Mechanical";
const FE_QUESTIONS = 110;

export const FE_STRUCTURE = {
  formats: [],
  mock: null,
  rules: [],
  subjects: ["Civil", "Electrical and Computer", MECHANICAL].map((name) => ({
    choiceGroup: DISCIPLINE,
    citation: { passage: "Examinees take the exam in one discipline.", sourceId: "notice" },
    name,
    questions: FE_QUESTIONS,
    topics: [],
    weight: null,
  })),
};

export const TWO_AREAS = ["Mathematics", "Languages"] as const;

export const TWO_AREA_MOCK_STRUCTURE = {
  formats: [],
  mock: {
    adaptive: false,
    citations: [],
    order: null,
    scoring: { description: "", method: "raw" },
    sections: TWO_AREAS.map((name) => ({
      day: null,
      kind: "objective",
      minutes: 12,
      name,
      questions: 8,
    })),
    timeLimitMinutes: 24,
    totalQuestions: 16,
  },
  rules: [],
  subjects: TWO_AREAS.map((name) => ({
    citation: { passage: "From the notice.", sourceId: "notice" },
    name,
    questions: 8,
    topics: [],
    weight: null,
  })),
};

/** An exam with no reading of its notice yet; the one already stored under `identityKey` when there is. */
export async function examFixture(attrs?: FixtureAttrs<Exam>) {
  const identityKey = attrs?.identityKey ?? `test-exam-${randomUUID()}`;

  await db
    .insert(tables.exams)
    .values({ country: "BR", language: "en", name: "Test Exam", ...attrs, identityKey })
    .onConflictDoNothing();

  return foundRow(await db.query.exams.findFirst({ where: { identityKey } }));
}

/** A new exam under its real key, and what of it a notice is read for, as a run that saves one says. */
export async function examIdentityFixture({
  board = null,
  country = "BR",
  language = "pt",
  name = `Concurso ${randomUUID()}`,
  ownerId = null,
  role = null,
}: Partial<Pick<Exam, "country" | "language" | "name" | "ownerId">> &
  Partial<Pick<ExamBlueprint, "board" | "role">> = {}) {
  const key = `${country}:${normalizeIdentityText(name)}`;

  const exam = await examFixture({
    country,
    identityKey: scopeIdentityKey({ key, ownerId }),
    language,
    name,
    ownerId,
    visibility: ownerId ? "private" : "public",
  });

  return { board, country, examId: exam.id, language, name, ownerId, role };
}

/**
 * A reading of an exam's notice, as core loads it: with its exam's name, country and key. Two with
 * one `identityKey` are of one exam, such as its jobs or its notice in two languages.
 */
export async function examBlueprintFixture({
  country,
  examId,
  identityKey,
  name,
  ...attrs
}: FixtureAttrs<ExamBlueprint, "edition" | "structure" | "topicFrequency"> &
  Partial<Pick<Exam, "country" | "identityKey" | "name">> = {}) {
  const exam = examId
    ? foundRow(await db.query.exams.findFirst({ where: { id: examId } }))
    : await examFixture({
        language: attrs.language ?? "en",
        ownerId: attrs.ownerId ?? null,
        visibility: attrs.visibility ?? "public",
        ...(country && { country }),
        ...(identityKey && { identityKey }),
        ...(name && { name }),
      });

  const reading = await db
    .insert(tables.examBlueprints)
    .values({
      examId: exam.id,
      language: "en",
      roleKey: normalizeIdentityText(attrs.role ?? ""),
      structure: { formats: ["multipleChoice"], subjects: [{ name: "Test subject", weight: 1 }] },
      ...fixtureProvenance(),
      ...attrs,
    })
    .returning()
    .then(foundRow);

  return { ...reading, country: exam.country, identityKey: exam.identityKey, name: exam.name };
}

/** With `goalId`, the goal reads the source too, as the learner's material or research's find. */
export async function learnerSourceFixture({
  goalId,
  ...attrs
}: FixtureAttrs<LearnerSource> &
  Pick<LearnerSource, "sourceId" | "userId"> & { goalId?: string | null }) {
  const link = foundRow(
    await db
      .insert(tables.learnerSources)
      .values({ origin: "upload", ...attrs })
      .returning(),
  );

  if (goalId) {
    await goalSourceFixture({ goalId, origin: link.origin, sourceId: link.sourceId });
  }

  return link;
}

export async function goalSourceFixture(
  attrs: FixtureAttrs<GoalSource> & Pick<GoalSource, "goalId" | "sourceId">,
) {
  return db
    .insert(tables.goalSources)
    .values({ origin: "upload", ...attrs })
    .returning()
    .then(foundRow);
}

export async function sourceChangeNoticeFixture(
  attrs: FixtureAttrs<SourceChangeNotice> & Pick<SourceChangeNotice, "sourceId">,
) {
  return db
    .insert(tables.sourceChangeNotices)
    .values({
      contentHash: `test-hash-${randomUUID()}`,
      fields: ["edition.questionCount"],
      language: "en",
      message: "The exam notice changed: the test now has 60 questions.",
      previousHash: `test-hash-${randomUUID()}`,
      ...fixtureProvenance(),
      ...attrs,
    })
    .returning()
    .then(foundRow);
}

export async function unnoticedSourceChangeFixture({
  changedAt = new Date(),
  previousHash = `test-hash-${randomUUID()}`,
  sourceId,
}: {
  changedAt?: Date;
  previousHash?: string;
  sourceId: string;
}) {
  const source = foundRow(
    await db
      .update(tables.sources)
      .set({
        unnoticedChangedAt: changedAt,
        unnoticedChanges:
          "- Test source text before it changed.\n+ Test source text after it changed.",
        unnoticedFromHash: previousHash,
        unnoticedRevision: sql`${tables.sources.unnoticedRevision} + ${1}`,
      })
      .where(eq(tables.sources.id, sourceId))
      .returning(),
  );

  return { previousHash, revision: source.unnoticedRevision };
}
