import { randomUUID } from "node:crypto";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { attemptFixture } from "@zoonk/testing/fixtures/learner";
import { libraryChapterFixture } from "@zoonk/testing/fixtures/library-chapters";
import { lessonSkillFixture, libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { libraryStepFixture } from "@zoonk/testing/fixtures/library-steps";
import { memoryFactFixture } from "@zoonk/testing/fixtures/memory";
import { playableStepContent } from "@zoonk/testing/fixtures/playable-step-contents";
import { brandFixture } from "@zoonk/testing/fixtures/products";
import { choiceItemContent, itemFixture, skillFixture } from "@zoonk/testing/fixtures/skills";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it, onTestFinished, vi } from "vitest";
import { generatedProvenance } from "../../_test-utils/generated-provenance";
import { mergeSkills } from "../../_test-utils/merge-skills";
import { requestLessonGenerationFor } from "../../lookahead/request-lesson-generation";
import { claimLibraryGeneration } from "../claims/generation-claim";
import { loadLessonSpecInputs } from "../curriculum/lesson-spec-inputs";
import { completeLessonContent } from "../generation/lesson-generation-state";
import { saveLessonContent } from "../lessons/_utils/save-lesson-content";
import { loadLessonReuse } from "../lessons/lesson-reuse";
import { temperatureSpec } from "../quality/_test-utils/written-lessons";
import { ensureSecondTake } from "./ensure-second-take";
import { getSecondTakeIdentityKey } from "./second-take-identity";
import * as sources from "./second-take-source";

const FIRST_MAP = {
  ideas: [{ label: "Equal parts", text: "The denominator names the size of each equal part." }],
  shape: "hub",
} as const;

async function firstLesson({
  homeChapterId = null,
  ownerId = null,
  skillId,
}: {
  homeChapterId?: string | null;
  ownerId?: string | null;
  skillId: string;
}) {
  const lesson = await libraryLessonFixture({
    canDo: "Compare the size of unit fractions.",
    contentStatus: "completed",
    description: "Compare equal parts of the same whole.",
    homeChapterId,
    level: "intermediate",
    ownerId,
    summary: { ...FIRST_MAP, ideas: [...FIRST_MAP.ideas] },
    title: "The size of equal parts",
    visibility: ownerId ? "private" : "public",
  });

  await Promise.all([
    lessonSkillFixture({ lessonId: lesson.id, skillId }),
    libraryStepFixture({ lessonId: lesson.id, position: 0, skillId }),
  ]);

  return lesson;
}

async function writtenTake(skillId: string) {
  const lesson = await libraryLessonFixture({
    contentStatus: "completed",
    identityKey: getSecondTakeIdentityKey({ ownerId: null, skillId }),
  });

  await Promise.all([
    lessonSkillFixture({ lessonId: lesson.id, skillId }),
    libraryStepFixture({ lessonId: lesson.id, position: 0, skillId }),
  ]);

  return lesson;
}

describe("second takes across skill merges", () => {
  it.each([false, true])(
    "loads the unwritten lesson's inputs (merge during the read: %s)",
    async (duringRead) => {
      const [user, duplicate, survivor] = await Promise.all([
        userFixture(),
        skillFixture({ name: "Unit fractions" }),
        skillFixture({ name: "Comparing unit fractions" }),
      ]);

      const source = await firstLesson({ skillId: duplicate.id });
      const lessonId = (await ensureSecondTake({ skillId: duplicate.id, userId: user.id }))!;

      const merge = () => mergeSkills({ duplicateId: duplicate.id, survivorId: survivor.id });

      if (duringRead) {
        const readSource = sources.findSecondTakeSource;
        // Commit a real merge between reading the lesson's identity and reading its source.
        const spy = vi
          .spyOn(sources, "findSecondTakeSource")
          .mockImplementationOnce(async (input) => {
            await merge();
            return readSource(input);
          });

        onTestFinished(() => {
          spy.mockRestore();
        });
      } else {
        await merge();
      }

      await expect(loadLessonSpecInputs(lessonId)).resolves.toMatchObject({
        prompt: {
          lessonTitle: source.title,
          secondTake: { firstLessonMap: FIRST_MAP },
          skills: [survivor.name],
        },
      });

      await expect(
        ensureSecondTake({ skillId: duplicate.id, userId: user.id }),
      ).resolves.toBeNull();

      await expect(ensureSecondTake({ skillId: survivor.id, userId: user.id })).resolves.toBe(
        lessonId,
      );
    },
  );

  it("serves the same written lesson for the survivor without owing a new one", async () => {
    const [user, duplicate, survivor] = await Promise.all([
      userFixture(),
      skillFixture(),
      skillFixture(),
    ]);

    await firstLesson({ skillId: duplicate.id });
    const lesson = await writtenTake(duplicate.id);

    await mergeSkills({ duplicateId: duplicate.id, survivorId: survivor.id });

    await expect(
      db.query.lessonSkills.findMany({
        columns: { skillId: true },
        where: { lessonId: lesson.id },
      }),
    ).resolves.toStrictEqual([{ skillId: survivor.id }]);

    await expect(ensureSecondTake({ skillId: survivor.id, userId: user.id })).resolves.toBeNull();
  });

  it("sets aside the duplicate when both skills have a written take", async () => {
    const [duplicate, survivor] = await Promise.all([skillFixture(), skillFixture()]);

    const [discarded, kept] = await Promise.all([
      writtenTake(duplicate.id),
      writtenTake(survivor.id),
    ]);

    await mergeSkills({ duplicateId: duplicate.id, survivorId: survivor.id });

    await expect(
      db.query.lessons.findFirst({ where: { id: discarded.id } }).then(foundRow),
    ).resolves.toMatchObject({ contentStatus: "completed", setAsideAt: expect.any(Date) });

    await expect(
      db.query.lessons.findFirst({ where: { id: kept.id } }).then(foundRow),
    ).resolves.toMatchObject({ contentStatus: "completed", setAsideAt: null });
  });

  it.each([
    { contentStatus: "failed" as const, setAsideAt: null },
    { contentStatus: "completed" as const, setAsideAt: new Date() },
  ])(
    "keeps the duplicate's written take when the survivor's is unusable (%o)",
    async (unusable) => {
      const [duplicate, survivor] = await Promise.all([skillFixture(), skillFixture()]);

      const [written, dropped] = await Promise.all([
        writtenTake(duplicate.id),
        libraryLessonFixture({
          ...unusable,
          identityKey: getSecondTakeIdentityKey({ ownerId: null, skillId: survivor.id }),
        }),
      ]);

      await mergeSkills({ duplicateId: duplicate.id, survivorId: survivor.id });

      await expect(
        db.query.lessonSkills.findMany({
          columns: { skillId: true },
          where: { lessonId: written.id },
        }),
      ).resolves.toStrictEqual([{ skillId: survivor.id }]);

      await expect(
        db.query.lessons.findFirst({ where: { id: dropped.id } }).then(foundRow),
      ).resolves.toMatchObject({ setAsideAt: expect.any(Date) });
    },
  );
});

describe(ensureSecondTake, () => {
  it("teaches a skill again from each company's own lesson, and the library's from the library's", async () => {
    const [skill, user, brand] = await Promise.all([skillFixture(), userFixture(), brandFixture()]);

    const contentOwner = { organizationId: brand.id, teamOnly: false };
    const course = await courseFixture({ organizationId: brand.id });

    const home = await libraryChapterFixture({ homeCourseId: course.id, organizationId: brand.id });

    const lesson = await firstLesson({ homeChapterId: home.id, skillId: skill.id });

    await db
      .update(tables.lessons)
      .set({ organizationId: brand.id })
      .where(eq(tables.lessons.id, lesson.id));

    await expect(ensureSecondTake({ skillId: skill.id, userId: user.id })).resolves.toBeNull();

    const takeId = await ensureSecondTake({ contentOwner, skillId: skill.id, userId: user.id });

    await expect(
      db.query.lessons.findFirst({ where: { id: takeId! } }).then(foundRow),
    ).resolves.toMatchObject({
      identityKey: getSecondTakeIdentityKey({ contentOwner, ownerId: null, skillId: skill.id }),
      organizationId: brand.id,
    });
  });

  it("converges under concurrent asks and retries, and all learners see the one written lesson", async () => {
    const [first, other, skill] = await Promise.all([userFixture(), userFixture(), skillFixture()]);
    await firstLesson({ skillId: skill.id });

    const [lessonId, concurrent] = await Promise.all([
      ensureSecondTake({ skillId: skill.id, userId: first.id }),
      ensureSecondTake({ skillId: skill.id, userId: other.id }),
    ]);

    expect(lessonId).not.toBeNull();
    expect(concurrent).toBe(lessonId);
    await expect(ensureSecondTake({ skillId: skill.id, userId: first.id })).resolves.toBe(lessonId);

    await expect(
      requestLessonGenerationFor({ lessonId: lessonId ?? "", userId: first.id }),
    ).resolves.toStrictEqual({ status: "notFound" });

    const row = foundRow(
      await db.query.lessons.findFirst({
        where: {
          identityKey: getSecondTakeIdentityKey({ ownerId: null, skillId: skill.id }),
          language: skill.language,
        },
        with: { chapters: true, skills: true },
      }),
    );

    expect(row).toMatchObject({
      chapters: [],
      estimatedMinutes: 4,
      homeChapterId: null,
      id: lessonId,
      ownerId: null,
      skills: [{ skillId: skill.id }],
      visibility: "public",
    });

    const workflowRunId = randomUUID();

    await expect(
      claimLibraryGeneration({ id: row.id, target: "lessonContent", workflowRunId }),
    ).resolves.toBe("claimed");

    await saveLessonContent({
      language: skill.language,
      lessonId: row.id,
      screens: [
        {
          content: playableStepContent.check,
          kind: "check",
          mathItem: null,
          provenance: {
            ...generatedProvenance({ generatedAt: new Date(), runId: workflowRunId }),
            sources: [],
          },
          skillId: skill.id,
          standsAlone: true,
        },
      ],
      summary: { ...FIRST_MAP, ideas: [...FIRST_MAP.ideas] },
      workflowRunId,
    });

    await expect(completeLessonContent({ lessonId: row.id, workflowRunId })).resolves.toBe(true);

    await expect(
      db.query.steps.findFirst({ where: { lessonId: row.id } }).then(foundRow),
    ).resolves.toMatchObject({ itemId: null, kind: "check", skillId: skill.id });

    await expect(db.$count(tables.items, eq(tables.items.skillId, skill.id))).resolves.toBe(0);

    await expect(ensureSecondTake({ skillId: skill.id, userId: other.id })).resolves.toBeNull();
  });

  it("uses the owner's scope for a private skill and rejects a second learner", async () => {
    const [owner, other] = await Promise.all([userFixture(), userFixture()]);
    const skill = await skillFixture({ ownerId: owner.id, visibility: "private" });
    await firstLesson({ ownerId: owner.id, skillId: skill.id });

    await expect(ensureSecondTake({ skillId: skill.id, userId: other.id })).resolves.toBeNull();

    const lessonId = await ensureSecondTake({ skillId: skill.id, userId: owner.id });

    await expect(
      db.query.lessons.findFirst({ where: { id: lessonId ?? "" } }).then(foundRow),
    ).resolves.toMatchObject({
      identityKey: getSecondTakeIdentityKey({ ownerId: owner.id, skillId: skill.id }),
      ownerId: owner.id,
      visibility: "private",
    });

    await expect(loadLessonReuse({ lessonId: lessonId ?? "" })).resolves.toBe("personal");

    await libraryStepFixture({ lessonId: lessonId ?? "", skillId: skill.id });

    await db
      .update(tables.lessons)
      .set({ contentStatus: "completed" })
      .where(eq(tables.lessons.id, lessonId ?? ""));

    await expect(ensureSecondTake({ skillId: skill.id, userId: owner.id })).resolves.toBeNull();
  });

  it("writes nothing if a public skill has no public lesson with a map", async () => {
    const [user, skill] = await Promise.all([userFixture(), skillFixture()]);

    const [unmapped] = await Promise.all([
      libraryLessonFixture({ contentStatus: "completed" }),
      firstLesson({ ownerId: user.id, skillId: skill.id }),
    ]);

    await lessonSkillFixture({ lessonId: unmapped.id, skillId: skill.id });

    await expect(ensureSecondTake({ skillId: skill.id, userId: user.id })).resolves.toBeNull();

    await expect(
      db.query.lessons.findFirst({
        where: {
          identityKey: getSecondTakeIdentityKey({ ownerId: null, skillId: skill.id }),
          language: skill.language,
        },
      }),
    ).resolves.toBeUndefined();
  });

  it("plans from a drawn lesson's facts and misses, and still from its facts once it's reset", async () => {
    const [user, skill] = await Promise.all([userFixture(), skillFixture()]);
    const source = await firstLesson({ skillId: skill.id });
    const facts = ["More equal parts make each one smaller."];

    await Promise.all([
      db
        .update(tables.lessons)
        .set({
          spec: {
            ...temperatureSpec(),
            brief: {
              facts,
              goal: "",
              learner: "",
              made: "drawing",
              practice: { does: "", tool: null },
            },
            screens: [],
          },
        })
        .where(eq(tables.lessons.id, source.id)),
      libraryStepFixture({
        content: {
          drawn: {
            ask: "Cut the bar into smaller pieces",
            drawing: randomUUID(),
            kind: "try",
            misses: [{ line: "Two parts are bigger than four.", places: [1], word: "Bigger" }],
            press: "Cut",
            start: 0,
            works: { line: "Eight parts are smaller.", places: [2], word: "Smaller" },
          },
          text: "Eight parts are smaller.",
        },
        kind: "explanation",
        lessonId: source.id,
        position: 1,
      }),
    ]);

    const lessonId = (await ensureSecondTake({ skillId: skill.id, userId: user.id }))!;

    await expect(loadLessonSpecInputs(lessonId)).resolves.toMatchObject({
      prompt: {
        secondTake: {
          facts,
          firstLessonMap: FIRST_MAP,
          wrongAnswers: [
            {
              answer: "Bigger",
              question: "Cut the bar into smaller pieces",
              reason: "Two parts are bigger than four.",
            },
          ],
        },
      },
    });

    await db
      .update(tables.lessons)
      .set({ contentStatus: "pending", summary: null })
      .where(eq(tables.lessons.id, source.id));

    await expect(loadLessonSpecInputs(lessonId)).resolves.toMatchObject({
      prompt: { lessonTitle: source.title, secondTake: { facts, firstLessonMap: null } },
    });
  });

  it("keeps shared spec inputs on Library content, with check and item distractors", async () => {
    const [user, skill, course] = await Promise.all([
      userFixture({ name: "LEARNER_NAME_SENTINEL" }),
      skillFixture({ name: "Compare unit fractions" }),
      courseFixture({ title: "Mathematics" }),
    ]);

    const chapter = await libraryChapterFixture({ homeCourseId: course.id, title: "Fractions" });
    const source = await firstLesson({ homeChapterId: chapter.id, skillId: skill.id });

    const [item] = await Promise.all([
      itemFixture({
        content: {
          ...choiceItemContent("Which fraction names one piece of a whole cut into four?"),
          options: [
            {
              isCorrect: true,
              misconception: null,
              reason: "Four pieces make a whole.",
              text: "1/4",
            },
            {
              isCorrect: false,
              misconception: "Confuses the count and size",
              reason: "One half takes two of the four pieces.",
              text: "1/2",
            },
          ],
        },
        skillId: skill.id,
      }),
      goalFixture({ details: { goal: "LEARNER_GOAL_SENTINEL" }, userId: user.id }),
      memoryFactFixture({ statement: "LEARNER_MEMORY_SENTINEL", userId: user.id }),
      attemptFixture({
        answer: { text: "LEARNER_ANSWER_SENTINEL" },
        skillId: skill.id,
        userId: user.id,
      }),
    ]);

    const content = {
      basis: null,
      options: [
        {
          id: "small",
          isCorrect: true,
          reason: "There are more equal pieces in the whole.",
          text: "1/5",
        },
        {
          id: "large",
          isCorrect: false,
          reason: "Two equal pieces are larger than five equal pieces.",
          text: "1/2",
        },
      ],
      question: "Which unit fraction is smaller?",
    };

    await Promise.all([
      ...[1, 2].map((position) =>
        libraryStepFixture({
          content,
          kind: "check",
          lessonId: source.id,
          position,
          skillId: skill.id,
        }),
      ),
      libraryStepFixture({ itemId: item.id, lessonId: source.id, position: 3, skillId: skill.id }),
    ]);

    const lessonId = await ensureSecondTake({ skillId: skill.id, userId: user.id });
    const inputs = await loadLessonSpecInputs(lessonId ?? "");

    expect(inputs?.prompt).toMatchObject({
      chapterTitle: "Fractions",
      courseTitle: "Mathematics",
      language: "en",
      lessonCanDo: source.canDo,
      lessonDescription: source.description,
      lessonTitle: source.title,
      level: "intermediate",
      secondTake: {
        firstLessonMap: FIRST_MAP,
        wrongAnswers: [
          { answer: "1/2", question: content.question, reason: content.options[1]?.reason },
          {
            answer: "1/2",
            question: "Which fraction names one piece of a whole cut into four?",
            reason: "Confuses the count and size: One half takes two of the four pieces.",
          },
        ],
      },
      skills: [skill.name],
    });

    expect(inputs?.prompt.quick).toBeUndefined();
    expect(inputs?.prompt.chapterLessons).toBeUndefined();
    expect(JSON.stringify(inputs?.prompt)).not.toContain("SENTINEL");
  });
});
