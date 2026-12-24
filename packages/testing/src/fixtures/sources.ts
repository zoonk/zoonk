import { randomUUID } from "node:crypto";
import {
  type ExamBlueprint,
  type GoalSource,
  type LearnerSource,
  type Source,
  type SourceChangeNotice,
  found,
  newSource,
  prisma,
} from "@zoonk/db";
import { type FixtureAttrs, fixtureProvenance, jsonAttrs } from "./_utils/fixture-attrs";

export async function sourceFixture(
  attrs?: FixtureAttrs<Omit<Source, "hasReadableText">, "reusePolicy" | "structure">,
) {
  const key = randomUUID();
  const url = `https://example.test/sources/${key}`;

  return prisma.orm.public.Source.create(
    newSource({
      contentHash: `test-hash-${key}`,
      fetchedAt: new Date(),
      identityKey: url,
      kind: "official",
      language: "en",
      title: "Test source",
      url,
      ...jsonAttrs(attrs),
    }),
  );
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

export async function examBlueprintFixture(
  attrs?: FixtureAttrs<ExamBlueprint, "edition" | "structure" | "topicFrequency">,
) {
  return prisma.orm.public.ExamBlueprint.create({
    country: "BR",
    identityKey: `test-exam-${randomUUID()}`,
    language: "en",
    name: "Test Exam",
    structure: { formats: ["multipleChoice"], subjects: [{ name: "Test subject", weight: 1 }] },
    ...fixtureProvenance(),
    ...jsonAttrs(attrs),
  });
}

/** With `goalId`, the goal reads the source too, as the learner's material or research's find. */
export async function learnerSourceFixture({
  goalId,
  ...attrs
}: FixtureAttrs<LearnerSource> &
  Pick<LearnerSource, "sourceId" | "userId"> & { goalId?: string | null }) {
  const link = await prisma.orm.public.LearnerSource.create({
    origin: "upload",
    ...jsonAttrs(attrs),
  });

  if (goalId) {
    await goalSourceFixture({ goalId, origin: link.origin, sourceId: link.sourceId });
  }

  return link;
}

export async function goalSourceFixture(
  attrs: FixtureAttrs<GoalSource> & Pick<GoalSource, "goalId" | "sourceId">,
) {
  return prisma.orm.public.GoalSource.create({ origin: "upload", ...jsonAttrs(attrs) });
}

export async function sourceChangeNoticeFixture(
  attrs: FixtureAttrs<SourceChangeNotice> & Pick<SourceChangeNotice, "sourceId">,
) {
  return prisma.orm.public.SourceChangeNotice.create({
    contentHash: `test-hash-${randomUUID()}`,
    fields: ["edition.questionCount"],
    language: "en",
    message: "The exam notice changed: the test now has 60 questions.",
    previousHash: `test-hash-${randomUUID()}`,
    ...fixtureProvenance(),
    ...jsonAttrs(attrs),
  });
}

export async function unnoticedSourceChangeFixture({
  changedAt = new Date(),
  changes = "- Test source text before it changed.\n+ Test source text after it changed.",
  previousHash = `test-hash-${randomUUID()}`,
  sourceId,
}: {
  changedAt?: Date;
  changes?: string;
  previousHash?: string;
  sourceId: string;
}) {
  const source = await found(
    prisma.orm.public.Source.where({ id: sourceId }).updateAll((current, { fns }) => ({
      unnoticedChangedAt: changedAt,
      unnoticedChanges: changes,
      unnoticedFromHash: previousHash,
      unnoticedRevision: fns.add(current.unnoticedRevision, 1),
    })),
  );

  return { previousHash, revision: source.unnoticedRevision };
}
