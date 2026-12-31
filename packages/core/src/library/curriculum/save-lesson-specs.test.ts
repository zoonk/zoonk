import { randomUUID } from "node:crypto";
import { generateSearchTerms } from "@zoonk/ai/tasks/identity/library-search-terms";
import { type LessonSpec } from "@zoonk/ai/tasks/lesson-spec/lesson-spec-rules";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { goalFixture, planFixture, planItemFixture } from "@zoonk/testing/fixtures/goals";
import {
  courseChapterFixture,
  libraryChapterFixture,
} from "@zoonk/testing/fixtures/library-chapters";
import {
  chapterLessonFixture,
  libraryLessonFixture,
} from "@zoonk/testing/fixtures/library-lessons";
import { libraryStepFixture } from "@zoonk/testing/fixtures/library-steps";
import { sourceFixture } from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { normalizeString } from "@zoonk/utils/string";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { runDeferredWork } from "../../_test-utils/deferred-work";
import { generatedProvenance } from "../../_test-utils/generated-provenance";
import { claimLibraryGeneration } from "../claims/generation-claim";
import { mockDecision, mockSearchTerms, uniqueWord } from "../identity/_test-utils/identity-mocks";
import { getDeepeningLessonIdentityKey } from "../lessons/deepening-lesson-identity";
import { temperatureSpec } from "../quality/_test-utils/written-lessons";
import { loadLessonSpecInputs } from "./lesson-spec-inputs";
import { saveLessonSpecs } from "./save-lesson-specs";

const provenance = generatedProvenance({ generatedAt: new Date() });

const scope = {
  generalGoal: null,
  language: "en",
  ownerId: null,
  targetLanguage: null,
  teamId: null,
};

function splitPart(title: string): LessonSpec {
  const word = uniqueWord();
  const spec = temperatureSpec();

  return {
    ...spec,
    skills: spec.skills.map((skill) => ({ ...skill, name: `${skill.name} ${word}` })),
    title: `${title} ${word}`,
  };
}

async function chapterWithLessons() {
  const chapter = await libraryChapterFixture();

  const [first, planned, last] = await Promise.all([
    libraryLessonFixture({
      homeChapterId: chapter.id,
      specStatus: "pending",
      title: "Temperatures",
    }),
    libraryLessonFixture({ homeChapterId: chapter.id }),
    libraryLessonFixture({ homeChapterId: chapter.id }),
  ]);

  await Promise.all([
    chapterLessonFixture({ chapterId: chapter.id, lessonId: first.id, position: 0 }),
    chapterLessonFixture({ chapterId: chapter.id, lessonId: planned.id, position: 1 }),
    chapterLessonFixture({ chapterId: chapter.id, lessonId: last.id, position: 2 }),
  ]);

  return { chapter, first, last, planned };
}

describe(saveLessonSpecs, () => {
  beforeEach(() => {
    mockSearchTerms([uniqueWord()]);
    mockDecision(null);
  });

  it("expires every course outline embedding a saved lesson estimate", async () => {
    const { chapter, first } = await chapterWithLessons();
    const courses = await Promise.all([courseFixture(), courseFixture()]);

    await Promise.all(
      courses.map((course) => courseChapterFixture({ chapterId: chapter.id, courseId: course.id })),
    );

    const workflowRunId = randomUUID();
    await claimLibraryGeneration({ id: first.id, target: "lessonSpec", workflowRunId });
    vi.stubEnv("ZOONK_APP", "api");
    vi.stubEnv("APP_CACHE_SECRET", "test-secret");
    const fetch = vi.fn().mockResolvedValue(new Response(null));
    vi.stubGlobal("fetch", fetch);
    const flush = runDeferredWork();

    await saveLessonSpecs({
      homeChapterId: chapter.id,
      lessonId: first.id,
      provenance,
      scope,
      specs: [temperatureSpec()],
      workflowRunId,
    });

    await flush();

    expect(fetch).toHaveBeenCalledWith(
      expect.any(URL),
      expect.objectContaining({
        body: expect.stringContaining(`course-curriculum:${courses[0]!.id}`),
      }),
    );

    expect(fetch).toHaveBeenCalledWith(
      expect.any(URL),
      expect.objectContaining({
        body: expect.stringContaining(`course-curriculum:${courses[1]!.id}`),
      }),
    );
  });

  it("stores the spec for the run that holds the claim and places split parts right after the lesson", async () => {
    const { chapter, first, last, planned } = await chapterWithLessons();
    const workflowRunId = randomUUID();

    await claimLibraryGeneration({ id: first.id, target: "lessonSpec", workflowRunId });

    const inputs = await loadLessonSpecInputs(first.id);

    expect(inputs?.prompt).toMatchObject({
      chapterLessons: [
        expect.objectContaining({ order: "after", title: planned.title }),
        expect.objectContaining({ order: "after", title: last.title }),
      ],
      lessonTitle: "Temperatures",
    });

    const saved = await saveLessonSpecs({
      homeChapterId: chapter.id,
      lessonId: first.id,
      provenance,
      scope,
      specs: [temperatureSpec(), splitPart("Temperatures, part two")],
      workflowRunId,
    });

    expect(saved.status).toBe("saved");

    const [, splitId] = saved.status === "saved" ? saved.lessonIds : [];

    const order = await db.query.chapterLessons.findMany({
      orderBy: { position: "asc" },
      where: { chapterId: chapter.id },
    });

    expect(order.map((entry) => entry.lessonId)).toStrictEqual([
      first.id,
      splitId,
      planned.id,
      last.id,
    ]);

    const [stored, split] = await Promise.all([
      db.query.lessons.findFirst({ where: { id: first.id } }).then(foundRow),
      db.query.lessons.findFirst({ where: { id: splitId ?? "" } }).then(foundRow),
    ]);

    expect(stored).toMatchObject({
      canDo: temperatureSpec().canDo,
      specStatus: "completed",
      title: temperatureSpec().title,
    });

    expect(split).toMatchObject({
      homeChapterId: chapter.id,
      specRunId: workflowRunId,
      specStatus: "completed",
    });

    expect([stored.spec, split.spec]).toStrictEqual([
      expect.objectContaining({ plannedAt: expect.any(String) }),
      expect.objectContaining({ plannedAt: expect.any(String) }),
    ]);
  });

  it("names a split lesson for the part it keeps, in its pending plan items too", async () => {
    const { chapter, first } = await chapterWithLessons();
    const user = await userFixture();
    const goal = await goalFixture({ userId: user.id });
    const plan = await planFixture({ goalId: goal.id });
    const part = splitPart("Temperatures below zero");

    const [todo, done] = await Promise.all([
      planItemFixture({
        lessonId: first.id,
        planId: plan.id,
        position: 0,
        titleSnapshot: first.title,
      }),
      planItemFixture({
        lessonId: first.id,
        planId: plan.id,
        position: 1,
        status: "done",
        titleSnapshot: first.title,
      }),
    ]);

    const workflowRunId = randomUUID();
    await claimLibraryGeneration({ id: first.id, target: "lessonSpec", workflowRunId });
    const kept = temperatureSpec();

    await saveLessonSpecs({
      homeChapterId: chapter.id,
      lessonId: first.id,
      provenance,
      scope,
      specs: [kept, part],
      workflowRunId,
    });

    const [lesson, items] = await Promise.all([
      db.query.lessons.findFirst({ where: { id: first.id } }).then(foundRow),
      db.query.planItems.findMany({ where: { id: { in: [todo.id, done.id] } } }),
    ]);

    expect(lesson).toMatchObject({
      description: kept.description,
      normalizedTitle: normalizeString(kept.title),
      title: kept.title,
    });

    expect(new Map(items.map((item) => [item.id, item.titleSnapshot]))).toStrictEqual(
      new Map([
        [todo.id, kept.title],
        [done.id, first.title],
      ]),
    );
  });

  it("has a new cover written for a company's lesson only once ours writes it again", async () => {
    const { organization } = await brandSiteFixture();
    const { title } = temperatureSpec();

    const coverAfterPlanning = async ({
      organizationId,
      wasWritten,
    }: {
      organizationId: string | null;
      wasWritten: boolean;
    }) => {
      const lesson = await libraryLessonFixture({
        coverLine: "The dial says 30, and she packs a coat.",
        normalizedTitle: normalizeString(title),
        organizationId,
        specStatus: "pending",
        title,
      });

      if (wasWritten) {
        await libraryStepFixture({ lessonId: lesson.id, retiredAt: new Date() });
      }

      const workflowRunId = randomUUID();
      await claimLibraryGeneration({ id: lesson.id, target: "lessonSpec", workflowRunId });

      await saveLessonSpecs({
        homeChapterId: null,
        lessonId: lesson.id,
        provenance,
        scope,
        specs: [temperatureSpec()],
        workflowRunId,
      });

      return db.query.lessons
        .findFirst({ columns: { coverLine: true, specStatus: true }, where: { id: lesson.id } })
        .then(foundRow);
    };

    const kept = { coverLine: "The dial says 30, and she packs a coat.", specStatus: "completed" };
    const theirs = { organizationId: organization.id };

    await expect(coverAfterPlanning({ ...theirs, wasWritten: false })).resolves.toStrictEqual(kept);

    await expect(coverAfterPlanning({ ...theirs, wasWritten: true })).resolves.toStrictEqual({
      ...kept,
      coverLine: null,
    });

    await expect(
      coverAfterPlanning({ organizationId: null, wasWritten: true }),
    ).resolves.toStrictEqual(kept);
  });

  it("batches the split parts’ skills and skips searching lessons whose skills are all new", async () => {
    const { chapter, first, planned } = await chapterWithLessons();
    const workflowRunId = randomUUID();
    const parts = [splitPart("Temperatures, part two"), splitPart("Temperatures, part three")];

    await claimLibraryGeneration({ id: first.id, target: "lessonSpec", workflowRunId });

    const saved = await saveLessonSpecs({
      homeChapterId: chapter.id,
      lessonId: first.id,
      provenance,
      scope,
      specs: [temperatureSpec(), ...parts],
      workflowRunId,
    });

    const splitIds = saved.status === "saved" ? saved.lessonIds.slice(1) : [];

    const calls = vi
      .mocked(generateSearchTerms)
      .mock.calls.map(([input]) => input.subjects.map((subject) => subject.item.title));

    const [splits, order] = await Promise.all([
      db.query.lessons.findMany({
        columns: { spec: false, summary: false },
        where: { id: { in: [...splitIds] } },
      }),
      db.query.chapterLessons.findMany({
        orderBy: { position: "asc" },
        where: { chapterId: chapter.id },
      }),
    ]);

    expect(calls).toStrictEqual([parts.flatMap((part) => part.skills.map((skill) => skill.name))]);

    expect(splitIds.map((id) => splits.find((lesson) => lesson.id === id)?.title)).toStrictEqual(
      parts.map((part) => part.title),
    );

    expect(order.map((entry) => entry.lessonId).slice(0, 4)).toStrictEqual([
      first.id,
      ...splitIds,
      planned.id,
    ]);
  });

  it("gives the parts this run splits off the laws their lesson reads, and leaves a reused lesson's alone", async () => {
    const { chapter, first, planned } = await chapterWithLessons();
    const [part, shared] = [splitPart("Temperatures, part two"), splitPart("Temperatures, recap")];
    const [earlierRun, workflowRunId] = [randomUUID(), randomUUID()];
    const law = await sourceFixture({ extractedText: "Art. 1º Texto." });

    await Promise.all([
      claimLibraryGeneration({ id: planned.id, target: "lessonSpec", workflowRunId: earlierRun }),
      claimLibraryGeneration({ id: first.id, target: "lessonSpec", workflowRunId }),
      db
        .insert(tables.lessonSources)
        .values({ articles: ["Art. 1º"], lessonId: first.id, sourceId: law.id }),
    ]);

    const earlier = await saveLessonSpecs({
      homeChapterId: chapter.id,
      lessonId: planned.id,
      provenance,
      scope,
      specs: [temperatureSpec(), shared],
      workflowRunId: earlierRun,
    });

    const saved = await saveLessonSpecs({
      homeChapterId: chapter.id,
      lessonId: first.id,
      provenance,
      scope,
      specs: [temperatureSpec(), part, shared],
      workflowRunId,
    });

    const [, sharedId] = earlier.status === "saved" ? earlier.lessonIds : [];
    const [, partId, reusedId] = saved.status === "saved" ? saved.lessonIds : [];

    expect(reusedId).toBe(sharedId);

    const links = await db.query.lessonSources.findMany({
      columns: { articles: true, lessonId: true },
      orderBy: { createdAt: "asc" },
      where: { sourceId: law.id },
    });

    expect(links).toStrictEqual([
      { articles: ["Art. 1º"], lessonId: first.id },
      { articles: ["Art. 1º"], lessonId: partId },
    ]);
  });

  it("puts the approved follow-up's new spec title on the lesson and its pending plan item", async () => {
    const user = await userFixture();
    const goal = await goalFixture({ userId: user.id });
    const plan = await planFixture({ goalId: goal.id });
    const anchor = await libraryLessonFixture({ title: "Stacks and queues" });

    const lesson = await libraryLessonFixture({
      identityKey: getDeepeningLessonIdentityKey({
        anchorId: anchor.id,
        ownerId: user.id,
        requestId: randomUUID(),
      }),
      ownerId: user.id,
      specStatus: "pending",
      title: anchor.title,
      visibility: "private",
    });

    const item = await planItemFixture({
      lessonId: lesson.id,
      planId: plan.id,
      status: "todo",
      titleSnapshot: anchor.title,
    });

    const workflowRunId = randomUUID();
    await claimLibraryGeneration({ id: lesson.id, target: "lessonSpec", workflowRunId });
    const spec = { ...temperatureSpec(), title: "Build a queue with two stacks" };

    await expect(
      saveLessonSpecs({
        homeChapterId: null,
        lessonId: lesson.id,
        provenance,
        scope: { ...scope, ownerId: user.id },
        specs: [spec],
        workflowRunId,
      }),
    ).resolves.toStrictEqual({ lessonIds: [lesson.id], status: "saved" });

    await expect(
      db.query.lessons.findFirst({ where: { id: lesson.id } }).then(foundRow),
    ).resolves.toMatchObject({ title: spec.title });

    await expect(
      db.query.planItems.findFirst({ where: { id: item.id } }).then(foundRow),
    ).resolves.toMatchObject({ titleSnapshot: spec.title });
  });

  it("keeps no split part of a plan whose run lost its claim before saving it", async () => {
    const { chapter, first } = await chapterWithLessons();
    const workflowRunId = randomUUID();
    await claimLibraryGeneration({ id: first.id, target: "lessonSpec", workflowRunId });
    const part = splitPart("Temperatures, part two");

    await db
      .update(tables.lessons)
      .set({ specStatus: "pending" })
      .where(eq(tables.lessons.id, first.id));

    await expect(
      saveLessonSpecs({
        homeChapterId: chapter.id,
        lessonId: first.id,
        provenance,
        scope,
        specs: [temperatureSpec(), part],
        workflowRunId,
      }),
    ).resolves.toStrictEqual({ status: "notClaimed" });

    const [split, placements] = await Promise.all([
      db.query.lessons.findFirst({ where: { title: part.title } }),
      db.$count(tables.chapterLessons, eq(tables.chapterLessons.chapterId, chapter.id)),
    ]);

    expect({ placements, specStatus: split?.specStatus }).toStrictEqual({
      placements: 3,
      specStatus: "pending",
    });
  });
});
