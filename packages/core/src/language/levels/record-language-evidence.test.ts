import { countRows, prisma } from "@zoonk/db";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { organizationFixture } from "@zoonk/testing/fixtures/orgs";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { wordFixture } from "@zoonk/testing/fixtures/words";
import { describe, expect, it } from "vitest";
import { loadLanguageStepEvidence, writeLanguageStepEvidence } from "./record-language-evidence";

const ENGLISH_BEGINNER = { level: "beginner" as const, targetLanguage: "en" };

async function learner() {
  const user = await userFixture();

  await goalFixture({
    details: { level: "A2", skillLevels: { listening: "B1" } },
    kind: "language",
    language: "pt",
    targetLanguage: "en",
    userId: user.id,
  });

  return user;
}

async function recordEvidence(input: Parameters<typeof loadLanguageStepEvidence>[0]) {
  const evidence = await loadLanguageStepEvidence(input);

  if (evidence) {
    await prisma.transaction((tx) => writeLanguageStepEvidence(tx, evidence));
  }
}

describe(writeLanguageStepEvidence, () => {
  it("starts each skill at the level test's level and counts the answer", async () => {
    const user = await learner();

    await recordEvidence({
      isCorrect: true,
      lesson: ENGLISH_BEGINNER,
      step: { kind: "listening", wordId: null },
      userId: user.id,
    });

    const listening = await prisma.orm.public.LanguageSkillLevel.where({
      language: "en",
      skill: "listening",
      userId: user.id,
    }).firstOrThrow();

    expect(listening).toMatchObject({
      score: 2,
      startScore: 2,
      windowCeiling: 1.5,
      windowCorrect: 1,
      windowTotal: 1,
    });
  });

  it("remembers a word learned once, whatever the answers", async () => {
    const user = await learner();
    const org = await organizationFixture();
    const word = await wordFixture({ organizationId: org.id, targetLanguage: "en" });
    const vocabulary = { kind: "vocabulary" as const, wordId: word.id };

    await recordEvidence({
      isCorrect: true,
      lesson: ENGLISH_BEGINNER,
      step: vocabulary,
      userId: user.id,
    });

    await recordEvidence({
      isCorrect: true,
      lesson: ENGLISH_BEGINNER,
      step: vocabulary,
      userId: user.id,
    });

    await recordEvidence({
      isCorrect: false,
      lesson: ENGLISH_BEGINNER,
      step: vocabulary,
      userId: user.id,
    });

    await expect(countRows(prisma.orm.public.LearnerWord.where({ userId: user.id }))).resolves.toBe(
      1,
    );
  });

  it("counts every answer given at the same moment, even before the skill has a level", async () => {
    const user = await learner();
    const org = await organizationFixture();
    const word = await wordFixture({ organizationId: org.id, targetLanguage: "en" });
    const answers = 5;

    await Promise.all(
      Array.from({ length: answers }, () =>
        recordEvidence({
          isCorrect: true,
          lesson: ENGLISH_BEGINNER,
          step: { kind: "vocabulary", wordId: word.id },
          userId: user.id,
        }),
      ),
    );

    const levels = await prisma.orm.public.LanguageSkillLevel.where({ userId: user.id }).all();

    expect(levels).toMatchObject([{ windowCorrect: answers, windowTotal: answers }]);

    await expect(countRows(prisma.orm.public.LearnerWord.where({ userId: user.id }))).resolves.toBe(
      1,
    );
  });
});
