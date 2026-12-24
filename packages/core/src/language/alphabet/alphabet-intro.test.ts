import { found, prisma } from "@zoonk/db";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { languageGoalFixture } from "@zoonk/testing/fixtures/language";
import { learningEventFixture } from "@zoonk/testing/fixtures/learning-events";
import { libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import {
  LEARNER_LOCK,
  holdLearnerLock,
  waitForBlockedStatement,
} from "../../_test-utils/learner-lock";
import { mockSession } from "../../_test-utils/mock-session";
import { getAlphabetIdentityKey } from "../../library/language/alphabet/alphabet-identity";
import { getLanguageUnitsView } from "../../view-models/language/get-language-units-view";
import { setReadingScript } from "../reading-script/set-reading-script";
import { skipAlphabetIntro } from "./skip-alphabet-intro";

const TIME_ZONE = "UTC";

async function alphabetLesson({
  contentStatus = "completed",
  targetLanguage,
}: {
  contentStatus?: "completed" | "running";
  targetLanguage: string;
}) {
  const identityKey = getAlphabetIdentityKey(targetLanguage);

  const existing = await prisma.orm.public.Lesson.where({ identityKey, language: "pt" }).first();

  if (existing && existing.contentStatus !== contentStatus) {
    return found(prisma.orm.public.Lesson.where({ id: existing.id }).updateAll({ contentStatus }));
  }

  return (
    existing ??
    libraryLessonFixture({
      canDo: "Ler e dizer as cinco vogais do hiragana",
      contentStatus,
      estimatedMinutes: 5,
      identityKey,
      language: "pt",
      targetLanguage,
      title: "Seu primeiro hiragana",
    })
  );
}

const hiraganaLesson = () => alphabetLesson({ targetLanguage: "ja" });
const cyrillicLesson = () => alphabetLesson({ targetLanguage: "sr" });

async function serbianGoal() {
  const setup = await languageGoalFixture();

  const goal = await found(
    prisma.orm.public.Goal.where({ id: setup.goal.id }).updateAll({
      targetLanguage: "sr",
      timezone: TIME_ZONE,
    }),
  );

  mockSession(setup.user.id);
  return { ...setup, goal };
}

function readSerbianIn(readingScript: "Cyrl" | "Latn") {
  return setReadingScript({ input: { readingScript }, language: "sr" });
}

async function japaneseGoal() {
  const setup = await languageGoalFixture();

  const goal = await found(
    prisma.orm.public.Goal.where({ id: setup.goal.id }).updateAll({
      targetLanguage: "ja",
      timezone: TIME_ZONE,
    }),
  );

  mockSession(setup.user.id);
  return { ...setup, goal };
}

async function unitsAlphabet(goalId: string) {
  const result = await getLanguageUnitsView({ goalId });
  return result.status === "ready" ? result.units.alphabet : undefined;
}

describe("alphabet intro", () => {
  it("offers the new learner the script's alphabet lesson", async () => {
    const [alphabet, { goal }] = await Promise.all([hiraganaLesson(), japaneseGoal()]);

    await expect(unitsAlphabet(goal.id)).resolves.toStrictEqual({
      canDo: "Ler e dizer as cinco vogais do hiragana",
      lessonId: alphabet.id,
      pending: true,
      title: "Seu primeiro hiragana",
    });
  });

  it("is done once the learner finished the lesson", async () => {
    const [alphabet, { goal, user }] = await Promise.all([hiraganaLesson(), japaneseGoal()]);

    await learningEventFixture({ contentIds: { lessonId: alphabet.id }, userId: user.id });

    await expect(unitsAlphabet(goal.id)).resolves.toMatchObject({ pending: false });
  });

  it("isn't needed when the level test shows the learner reads the script", async () => {
    const [, { goal, user }] = await Promise.all([hiraganaLesson(), japaneseGoal()]);

    await prisma.orm.public.LanguageSkillLevel.create({
      language: "ja",
      score: 1,
      skill: "reading",
      startScore: 1,
      userId: user.id,
    });

    await expect(unitsAlphabet(goal.id)).resolves.toMatchObject({ pending: false });
  });

  it("isn't shown for a Latin script or before its lesson is written", async () => {
    const [english, korean] = await Promise.all([languageGoalFixture(), languageGoalFixture()]);

    await Promise.all([
      found(
        prisma.orm.public.Goal.where({ id: korean.goal.id }).updateAll({ targetLanguage: "ko" }),
      ),
      alphabetLesson({ contentStatus: "running", targetLanguage: "ko" }),
    ]);

    mockSession(english.user.id);

    await expect(unitsAlphabet(english.goal.id)).resolves.toBeNull();

    mockSession(korean.user.id);

    await expect(unitsAlphabet(korean.goal.id)).resolves.toBeNull();
  });

  it("skips only the learner's own goals in a script that isn't Latin", async () => {
    const [{ goal }, english, other] = await Promise.all([
      japaneseGoal(),
      languageGoalFixture(),
      userFixture(),
    ]);

    const topic = await goalFixture({ userId: english.user.id });

    mockSession(null);

    await expect(skipAlphabetIntro(goal.id)).resolves.toStrictEqual({ status: "unauthorized" });

    mockSession(other.id);

    await expect(skipAlphabetIntro(goal.id)).resolves.toStrictEqual({ status: "notFound" });

    mockSession(english.user.id);

    await expect(skipAlphabetIntro(english.goal.id)).resolves.toStrictEqual({
      status: "notLanguage",
    });

    await expect(skipAlphabetIntro(topic.id)).resolves.toStrictEqual({ status: "notLanguage" });
  });
});

describe("alphabet skip admission", () => {
  it("marks selection once, preserves current details, and serializes a duplicate skip", async () => {
    const { goal, user, plan } = await japaneseGoal();

    const holder = holdLearnerLock({
      beforeCommit: (tx) =>
        found(
          tx.orm.public.Goal.where({ id: goal.id }).updateAll({
            details: { ...(goal.details as object), concurrent: "kept" },
          }),
        ),
      userId: user.id,
    });

    const pid = await holder.pid;
    const skips = Promise.all([skipAlphabetIntro(goal.id), skipAlphabetIntro(goal.id)]);

    try {
      await waitForBlockedStatement(pid, LEARNER_LOCK);
      await waitForBlockedStatement(pid, /SELECT plan.id FROM plans/u);
    } finally {
      holder.release();
      await Promise.all([holder.done, skips]);
    }

    await expect(skips).resolves.toStrictEqual([{ status: "skipped" }, { status: "skipped" }]);

    await expect(
      prisma.orm.public.Plan.where({ id: plan.id }).firstOrThrow(),
    ).resolves.toMatchObject({ inputVersion: plan.inputVersion + 1 });

    await expect(
      prisma.orm.public.Goal.where({ id: goal.id }).firstOrThrow(),
    ).resolves.toMatchObject({
      details: { alphabetIntro: "skipped", concurrent: "kept", targetLevel: "B1+" },
    });

    await skipAlphabetIntro(goal.id);
  });

  it("rolls back admission if the goal becomes ineligible while it waits", async () => {
    const { goal, user, plan } = await japaneseGoal();

    const holder = holdLearnerLock({
      beforeCommit: async (tx) =>
        found(tx.orm.public.Goal.where({ id: goal.id }).updateAll({ targetLanguage: "en" })),
      userId: user.id,
    });

    const pid = await holder.pid;
    const skip = skipAlphabetIntro(goal.id);

    try {
      await waitForBlockedStatement(pid, LEARNER_LOCK);
    } finally {
      holder.release();
      await Promise.all([holder.done, skip]);
    }

    await expect(skip).resolves.toStrictEqual({ status: "notLanguage" });

    await expect(
      prisma.orm.public.Plan.where({ id: plan.id }).firstOrThrow(),
    ).resolves.toMatchObject({ inputVersion: plan.inputVersion });
  });

  it("leaves a Latin reader of Serbian without the Cyrillic alphabet, and gives it back in Cyrillic", async () => {
    const [alphabet, { goal, user }] = await Promise.all([cyrillicLesson(), serbianGoal()]);

    await readSerbianIn("Latn");

    const saved = await prisma.orm.public.Goal.where({ id: goal.id }).firstOrThrow();

    expect(saved.details).not.toHaveProperty("alphabetIntro");
    await expect(unitsAlphabet(goal.id)).resolves.toBeNull();
    await expect(skipAlphabetIntro(goal.id)).resolves.toStrictEqual({ status: "notLanguage" });

    await prisma.orm.public.LanguageSkillLevel.create({
      language: "sr",
      score: 1,
      skill: "reading",
      startScore: 1,
      userId: user.id,
    });

    await readSerbianIn("Cyrl");

    await expect(unitsAlphabet(goal.id)).resolves.toMatchObject({
      lessonId: alphabet.id,
      pending: true,
    });
  });
});
