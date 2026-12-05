import { randomUUID } from "node:crypto";
import { generateSearchTerms } from "@zoonk/ai/tasks/identity/library-search-terms";
import { type LessonSpec } from "@zoonk/ai/tasks/lesson-spec/lesson-spec-rules";
import { prisma } from "@zoonk/db";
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
import { sourceFixture } from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { normalizeString } from "@zoonk/utils/string";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { waitForBlockedStatement } from "../../_test-utils/learner-lock";
import { claimLibraryGeneration } from "../claims/generation-claim";
import { mockDecision, mockSearchTerms, uniqueWord } from "../identity/_test-utils/identity-mocks";
import { getDeepeningLessonIdentityKey } from "../lessons/deepening-lesson-identity";
import { temperatureSpec } from "../quality/_test-utils/written-lessons";
import { getSecondTakeIdentityKey } from "../second-takes/second-take-identity";
import { loadLessonSpecInputs } from "./lesson-spec-inputs";
import { saveLessonSpecs } from "./save-lesson-specs";

const provenance = {
  generatedAt: new Date(),
  model: "openai/gpt-6-sol",
  promptVersion: "v1",
  runId: "run",
};

const scope = { generalGoal: null, language: "en", ownerId: null, targetLanguage: null };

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
    vi.resetAllMocks();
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

    try {
      await saveLessonSpecs({
        homeChapterId: chapter.id,
        lessonId: first.id,
        provenance,
        scope,
        specs: [temperatureSpec()],
        workflowRunId,
      });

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
    } finally {
      vi.unstubAllEnvs();
      vi.unstubAllGlobals();
    }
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

    const order = await prisma.chapterLesson.findMany({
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
      prisma.lesson.findUniqueOrThrow({ where: { id: first.id } }),
      prisma.lesson.findUniqueOrThrow({ where: { id: splitId ?? "" } }),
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
      prisma.lesson.findUniqueOrThrow({ where: { id: first.id } }),
      prisma.planItem.findMany({ where: { id: { in: [todo.id, done.id] } } }),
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

  it("resolves several split parts together, with one search-terms call for their skills and one for the lessons", async () => {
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
      prisma.lesson.findMany({
        omit: { spec: true, summary: true },
        where: { id: { in: splitIds } },
      }),
      prisma.chapterLesson.findMany({
        orderBy: { position: "asc" },
        where: { chapterId: chapter.id },
      }),
    ]);

    expect(calls).toHaveLength(2);

    expect(calls).toStrictEqual(
      expect.arrayContaining([
        parts.map((part) => part.title),
        parts.flatMap((part) => part.skills.map((skill) => skill.name)),
      ]),
    );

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
      prisma.lessonSource.create({
        data: { articles: ["Art. 1º"], lessonId: first.id, sourceId: law.id },
      }),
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

    const links = await prisma.lessonSource.findMany({
      orderBy: { createdAt: "asc" },
      select: { articles: true, lessonId: true },
      where: { sourceId: law.id },
    });

    expect(links).toStrictEqual([
      { articles: ["Art. 1º"], lessonId: first.id },
      { articles: ["Art. 1º"], lessonId: partId },
    ]);
  });

  it("names a second take from its own plan instead of the lesson it explains again", async () => {
    const lesson = await libraryLessonFixture({
      description: "Physics works with numbers too big and too small to write out.",
      identityKey: getSecondTakeIdentityKey({ ownerId: null, skillId: randomUUID() }),
      specStatus: "pending",
      title: "Writing very big and very small numbers",
    });

    const workflowRunId = randomUUID();
    await claimLibraryGeneration({ id: lesson.id, target: "lessonSpec", workflowRunId });

    const spec = {
      ...temperatureSpec(),
      description: "Rebuild a tiny or huge number from its short form.",
      title: "Build back the original number",
    };

    await expect(
      saveLessonSpecs({
        homeChapterId: null,
        lessonId: lesson.id,
        provenance,
        scope,
        specs: [spec],
        workflowRunId,
      }),
    ).resolves.toStrictEqual({ lessonIds: [lesson.id], status: "saved" });

    await expect(
      prisma.lesson.findUniqueOrThrow({ where: { id: lesson.id } }),
    ).resolves.toMatchObject({
      canDo: spec.canDo,
      description: spec.description,
      normalizedTitle: normalizeString(spec.title),
      specStatus: "completed",
      title: spec.title,
    });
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
      prisma.lesson.findUniqueOrThrow({ where: { id: lesson.id } }),
    ).resolves.toMatchObject({ title: spec.title });

    await expect(
      prisma.planItem.findUniqueOrThrow({ where: { id: item.id } }),
    ).resolves.toMatchObject({ titleSnapshot: spec.title });
  });

  it("writes nothing for a run that doesn't hold the claim", async () => {
    const { chapter, first } = await chapterWithLessons();

    await expect(
      saveLessonSpecs({
        homeChapterId: chapter.id,
        lessonId: first.id,
        provenance,
        scope,
        specs: [temperatureSpec()],
        workflowRunId: randomUUID(),
      }),
    ).resolves.toStrictEqual({ status: "notClaimed" });

    await expect(
      prisma.lesson.findUniqueOrThrow({ where: { id: first.id } }),
    ).resolves.toMatchObject({ spec: null, specStatus: "pending" });
  });

  it("keeps no split part of a plan whose run lost its claim before saving it", async () => {
    const { chapter, first } = await chapterWithLessons();
    const workflowRunId = randomUUID();
    await claimLibraryGeneration({ id: first.id, target: "lessonSpec", workflowRunId });
    const part = splitPart("Temperatures, part two");

    await prisma.lesson.update({ data: { specStatus: "pending" }, where: { id: first.id } });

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
      prisma.lesson.findFirst({ where: { title: part.title } }),
      prisma.chapterLesson.count({ where: { chapterId: chapter.id } }),
    ]);

    expect({ placements, specStatus: split?.specStatus }).toStrictEqual({
      placements: 3,
      specStatus: "pending",
    });
  });

  it("marks nothing when the run loses its claim while it waits for a plan", async () => {
    const { chapter, first } = await chapterWithLessons();
    const workflowRunId = randomUUID();
    await claimLibraryGeneration({ id: first.id, target: "lessonSpec", workflowRunId });
    const user = await userFixture();
    const goal = await goalFixture({ userId: user.id });
    const plan = await planFixture({ goalId: goal.id });
    await planItemFixture({ lessonId: first.id, planId: plan.id });
    const held = Promise.withResolvers<number>();
    const released = Promise.withResolvers<null>();

    const holder = prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM plans WHERE id = ${plan.id}::uuid FOR UPDATE`;
      const [backend] = await tx.$queryRaw<{ pid: number }[]>`SELECT pg_backend_pid() AS pid`;
      held.resolve(backend?.pid ?? 0);
      await released.promise;
    });

    holder.catch((error: unknown) => held.reject(error));
    const holderPid = await held.promise;

    const saving = saveLessonSpecs({
      homeChapterId: chapter.id,
      lessonId: first.id,
      provenance,
      scope,
      specs: [temperatureSpec()],
      workflowRunId,
    });

    try {
      await waitForBlockedStatement(holderPid, /FOR UPDATE OF plan/u);
      await prisma.lesson.update({ data: { specStatus: "failed" }, where: { id: first.id } });
    } finally {
      released.resolve(null);
      await holder;
    }

    await expect(saving).resolves.toStrictEqual({ status: "notClaimed" });

    await expect(prisma.plan.findUniqueOrThrow({ where: { id: plan.id } })).resolves.toMatchObject({
      inputVersion: plan.inputVersion,
    });
  });
});
