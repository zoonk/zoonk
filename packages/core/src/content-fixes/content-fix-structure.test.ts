import { randomUUID } from "node:crypto";
import { db, foundRow, matching, tables } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import {
  courseChapterFixture,
  libraryChapterFixture,
} from "@zoonk/testing/fixtures/library-chapters";
import {
  chapterLessonFixture,
  lessonSkillFixture,
  libraryLessonFixture,
} from "@zoonk/testing/fixtures/library-lessons";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it, vi } from "vitest";
import * as editionFamily from "../courses/_utils/course-edition-family";
import { linkResolvedCourseEdition } from "../library/curriculum/link-resolved-course-edition";
import {
  approve,
  proposeFix,
  revertFix,
  signInApprover,
  signInProposer,
} from "./_test-utils/content-fix-steps";
import { proposeContentFix } from "./propose-content-fix";

async function apply(changes: object[]) {
  await signInProposer();
  const fix = await proposeFix({ changes, reason: "Correct the shared curriculum." });
  const { key } = await signInApprover();

  await expect(approve({ fixId: fix.id, key })).resolves.toMatchObject({
    fix: { status: "applied" },
  });

  return fix;
}

function checkBatch(changes: object[]) {
  return proposeContentFix(
    { fixes: changes.map((change) => ({ changes: [change] })), reason: "Split the editions." },
    { check: true },
  );
}

describe("staff curriculum collections", () => {
  it("checks two batches that unlink the same editions in opposite order at once", async () => {
    const unlinks = await Promise.all(
      [0, 1].map(async () => {
        const family = foundRow(await db.insert(tables.courseFamilies).values({}).returning());

        const [course, edition] = await Promise.all([
          courseFixture({ familyId: family.id, isPublished: true }),
          courseFixture({ familyId: family.id, isPublished: true, language: "es" }),
        ]);

        return { id: course.id, model: "Course", unlinkEdition: edition.id };
      }),
    );

    const read = editionFamily.readCourseEditionPair;
    const reads = Promise.withResolvers<null>();
    let waiting = 0;

    // Every check reads its pair before any locks a family, as when they arrive together.
    vi.spyOn(editionFamily, "readCourseEditionPair").mockImplementation(async (...args) => {
      waiting += 1;

      if (waiting === unlinks.length * 2) {
        reads.resolve(null);
      }

      await reads.promise;
      return read(...args);
    });

    await signInProposer();

    await expect(
      Promise.all([checkBatch(unlinks), checkBatch(unlinks.toReversed())]),
    ).resolves.toMatchObject([{ status: "checked" }, { status: "checked" }]);
  });

  it("links two published courses as editions and can undo the link", async () => {
    const [source, edition] = await Promise.all([
      courseFixture({ isPublished: true }),
      courseFixture({ isPublished: true, language: "pt" }),
    ]);

    const fix = await apply([{ id: source.id, linkEdition: edition.id, model: "Course" }]);
    const linked = foundRow(await db.query.courses.findFirst({ where: { id: source.id } }));

    expect(linked.familyId).toBeTruthy();

    await expect(
      db.query.courses.findFirst({ where: { id: edition.id } }).then(foundRow),
    ).resolves.toMatchObject({ familyId: linked.familyId });

    await signInProposer();

    const inverse = await revertFix({
      fixId: fix.id,
      reason: "These courses cover different topics.",
    });

    if (inverse.status !== "proposed") {
      throw new Error(JSON.stringify(inverse));
    }

    const { key } = await signInApprover();

    await expect(approve({ fixId: inverse.fix.id, key })).resolves.toMatchObject({
      fix: { status: "applied" },
    });

    await expect(
      db.$count(
        tables.courses,
        matching.courses({ familyId: { isNull: true }, id: { in: [source.id, edition.id] } }),
      ),
    ).resolves.toBe(2);
  });

  it.each([{ language: "en-GB" }, { targetLanguage: "es" }, { visibility: "private" as const }])(
    "refuses an incompatible course edition: %j",
    async (attrs) => {
      const [source, edition] = await Promise.all([
        courseFixture({ isPublished: true }),
        courseFixture({ isPublished: true, language: "pt", ...attrs }),
      ]);

      await signInProposer();

      await expect(
        proposeContentFix({
          changes: [{ id: source.id, linkEdition: edition.id, model: "Course" }],
          reason: "Link editions.",
        }),
      ).resolves.toMatchObject({ status: "invalid" });
    },
  );

  it("refuses to merge existing course families", async () => {
    const [first, second] = await Promise.all([
      db.insert(tables.courseFamilies).values({}).returning().then(foundRow),
      db.insert(tables.courseFamilies).values({}).returning().then(foundRow),
    ]);

    const [source, edition] = await Promise.all([
      courseFixture({ familyId: first.id, isPublished: true }),
      courseFixture({ familyId: second.id, isPublished: true, language: "pt" }),
    ]);

    await signInProposer();

    await expect(
      proposeContentFix({
        changes: [{ id: source.id, linkEdition: edition.id, model: "Course" }],
        reason: "Link editions.",
      }),
    ).resolves.toMatchObject({
      message: expect.stringContaining("different families"),
      status: "invalid",
    });
  });

  it("refuses to link a course that has an owner", async () => {
    const [source, owner] = await Promise.all([
      courseFixture({ isPublished: true }),
      userFixture(),
    ]);

    const edition = await courseFixture({ isPublished: true, language: "pt", userId: owner.id });

    await signInProposer();

    await expect(
      proposeContentFix({
        changes: [{ id: source.id, linkEdition: edition.id, model: "Course" }],
        reason: "Link editions.",
      }),
    ).resolves.toMatchObject({ message: expect.stringContaining("ownerless"), status: "invalid" });
  });

  it("reorders lessons, keeps addresses, and reverts the collection", async () => {
    const chapter = await libraryChapterFixture();
    const first = await libraryLessonFixture({ homeChapterId: chapter.id });
    const second = await libraryLessonFixture({ homeChapterId: chapter.id });
    await chapterLessonFixture({ chapterId: chapter.id, lessonId: first.id, position: 0 });
    await chapterLessonFixture({ chapterId: chapter.id, lessonId: second.id, position: 1 });
    const fix = await apply([{ id: chapter.id, model: "Chapter", setLessons: [second.id] }]);

    await expect(
      db.query.chapterLessons.findMany({ where: { chapterId: chapter.id } }),
    ).resolves.toMatchObject([{ lessonId: second.id, position: 0 }]);

    await expect(
      db.query.lessons.findFirst({ where: { id: first.id } }).then(foundRow),
    ).resolves.toMatchObject({ homeChapterId: chapter.id, slug: first.slug });

    await signInProposer();
    const inverse = await revertFix({ fixId: fix.id, reason: "Restore the original curriculum." });

    if (inverse.status !== "proposed") {
      throw new Error(JSON.stringify(inverse));
    }

    const { key } = await signInApprover();

    await expect(approve({ fixId: inverse.fix.id, key })).resolves.toMatchObject({
      fix: { status: "applied" },
    });

    await expect(
      db.query.chapterLessons.findMany({
        orderBy: { position: "asc" },
        where: { chapterId: chapter.id },
      }),
    ).resolves.toMatchObject([{ lessonId: first.id }, { lessonId: second.id }]);
  });

  it("reorders chapters without position collisions", async () => {
    const course = await courseFixture({ isPublished: true });
    const first = await libraryChapterFixture();
    const second = await libraryChapterFixture();

    await courseChapterFixture({
      chapterId: first.id,
      courseId: course.id,
      level: "beginner",
      position: 0,
    });

    await courseChapterFixture({
      chapterId: second.id,
      courseId: course.id,
      level: "beginner",
      position: 1,
    });

    await apply([
      {
        id: course.id,
        model: "Course",
        setChapters: [
          { area: null, chapterId: second.id, level: "beginner" },
          { area: null, chapterId: first.id, level: "beginner" },
        ],
      },
    ]);

    await expect(
      db.query.courseChapters.findMany({
        orderBy: { position: "asc" },
        where: { courseId: course.id },
      }),
    ).resolves.toMatchObject([
      { chapterId: second.id, position: 0 },
      { chapterId: first.id, position: 1 },
    ]);
  });

  it("changes chapter and lesson skill memberships while retaining their timestamps", async () => {
    const chapter = await libraryChapterFixture();
    const lesson = await libraryLessonFixture({ contentStatus: "completed" });
    const first = await skillFixture();
    const second = await skillFixture();
    const kept = await lessonSkillFixture({ lessonId: lesson.id, skillId: first.id });
    await apply([{ id: chapter.id, model: "Chapter", setSkills: [first.id, second.id] }]);
    await apply([{ id: lesson.id, model: "Lesson", setSkills: [first.id, second.id] }]);

    await expect(
      db.query.lessonSkills
        .findFirst({ where: { lessonId: lesson.id, skillId: first.id } })
        .then(foundRow),
    ).resolves.toMatchObject({ createdAt: kept.createdAt });
  });

  it("refuses a newly cyclic edge while allowing removal from an existing cycle", async () => {
    const first = await skillFixture();
    const second = await skillFixture();
    await apply([{ id: first.id, model: "Skill", setPrerequisites: [second.id] }]);
    await signInProposer();

    await expect(
      proposeContentFix({
        changes: [{ id: second.id, model: "Skill", setPrerequisites: [first.id] }],
        reason: "Would create a cycle.",
      }),
    ).resolves.toMatchObject({ message: expect.stringContaining("cycle"), status: "invalid" });

    await db
      .insert(tables.skillPrerequisites)
      .values({ prerequisiteId: first.id, skillId: second.id });

    await apply([{ id: first.id, model: "Skill", setPrerequisites: [] }]);
  });

  it("refuses empty, duplicate, dangling, private, cross-language and merged children", async () => {
    const chapter = await libraryChapterFixture();
    const publicLesson = await libraryLessonFixture();
    const privateLesson = await libraryLessonFixture({ visibility: "private" });
    const otherLanguage = await libraryLessonFixture({ language: "pt" });
    await signInProposer();

    const invalidLessons = [
      [],
      [publicLesson.id, publicLesson.id],
      [randomUUID()],
      [privateLesson.id],
      [otherLanguage.id],
    ];

    await expect(
      Promise.all(
        invalidLessons.map((lessons) =>
          proposeContentFix({
            changes: [{ id: chapter.id, model: "Chapter", setLessons: lessons }],
            reason: "Invalid curriculum.",
          }),
        ),
      ),
    ).resolves.toMatchObject(invalidLessons.map(() => ({ status: "invalid" })));

    const survivor = await skillFixture();
    const merged = await skillFixture({ mergedIntoId: survivor.id });

    await expect(
      proposeContentFix({
        changes: [{ id: chapter.id, model: "Chapter", setSkills: [merged.id] }],
        reason: "Merged skill.",
      }),
    ).resolves.toMatchObject({ message: expect.stringContaining(survivor.id), status: "invalid" });
  });
});

describe("shared plan graphs", () => {
  it("fixes future language graphs, reverts and refuses invalid references", async () => {
    const course = await courseFixture({ isPublished: true });
    const skill = await skillFixture();

    const graph = {
      skills: [
        {
          area: null,
          courseIds: [course.id],
          lessons: 1,
          name: skill.name,
          round: 0,
          skillId: skill.id,
          weight: null,
        },
      ],
    };

    const row = foundRow(
      await db
        .insert(tables.languageSkillGraphs)
        .values({
          generatedAt: new Date(),
          graph,
          model: "test",
          primaryCourseId: course.id,
          promptKey: randomUUID(),
          promptVersion: "test",
          runId: "test",
        })
        .returning(),
    );

    const fixed = { ...graph, skills: graph.skills.map((entry) => ({ ...entry, lessons: 2 })) };

    const fix = await apply([
      { id: row.id, model: "LanguageSkillGraph", setGraph: { graph: fixed } },
    ]);

    expect(fix.effects).toContainEqual({ kind: "existingPlanGraphsKept" });

    await expect(
      db.query.languageSkillGraphs.findFirst({ where: { id: row.id } }).then(foundRow),
    ).resolves.toMatchObject({ graph: fixed });

    await signInProposer();

    const invalidGraphs = [
      { ...graph, skills: [...graph.skills, ...graph.skills] },
      { ...graph, skills: [{ ...graph.skills[0], skillId: randomUUID() }] },
      { ...graph, skills: [{ ...graph.skills[0], round: 10 }] },
      { ...graph, skills: [{ ...graph.skills[0], weight: 6 }] },
      {
        ...graph,
        optionSkills: [{ ...graph.skills[0], after: randomUUID(), skillId: randomUUID() }],
      },
    ];

    await expect(
      Promise.all(
        invalidGraphs.map((invalid) =>
          proposeContentFix({
            changes: [{ id: row.id, model: "LanguageSkillGraph", setGraph: { graph: invalid } }],
            reason: "Invalid graph.",
          }),
        ),
      ),
    ).resolves.toMatchObject(invalidGraphs.map(() => ({ status: "invalid" })));

    const inverse = await revertFix({ fixId: fix.id, reason: "Restore graph." });

    if (inverse.status !== "proposed") {
      throw new Error(JSON.stringify(inverse));
    }

    const { key } = await signInApprover();

    await expect(approve({ fixId: inverse.fix.id, key })).resolves.toMatchObject({
      fix: { status: "applied" },
    });
  });

  it("refuses a second edition in the same content language", async () => {
    const family = foundRow(await db.insert(tables.courseFamilies).values({}).returning());

    const [source, extra] = await Promise.all([
      courseFixture({ familyId: family.id, isPublished: true }),
      courseFixture({ isPublished: true, language: "pt-BR" }),
    ]);

    const changes = [{ id: source.id, linkEdition: extra.id, model: "Course" }];
    await signInProposer();
    const pending = await proposeFix({ changes, reason: "Link the new edition." });
    await courseFixture({ familyId: family.id, isPublished: true, language: "pt" });

    await expect(
      proposeContentFix({ changes, reason: "Link the new edition." }),
    ).resolves.toMatchObject({ status: "invalid" });

    const { key } = await signInApprover();

    await expect(approve({ fixId: pending.id, key })).resolves.toMatchObject({
      fix: { status: "stale" },
    });
  });

  it("keeps a detached edition separate when it was linked through another family member", async () => {
    const [family, user] = await Promise.all([
      db.insert(tables.courseFamilies).values({}).returning().then(foundRow),
      userFixture(),
    ]);

    const [anchor, source, edition] = await Promise.all([
      courseFixture({ familyId: family.id, isPublished: true }),
      courseFixture({ familyId: family.id, isPublished: true, language: "es" }),
      courseFixture({ isPublished: true, language: "pt" }),
    ]);

    async function candidate(originId: string, course: { id: string; language: string }) {
      const goal = await goalFixture({
        language: course.language,
        primaryCourseId: course.id,
        sourceCourseId: originId,
        userId: user.id,
      });

      return planFixture({
        goalId: goal.id,
        graph: {
          editionCandidate: true,
          skills: [
            { courseIds: [course.id], lessons: 1, name: "Study", round: 0, skillId: randomUUID() },
          ],
        },
      });
    }

    await candidate(source.id, edition);
    await linkResolvedCourseEdition({ courseId: edition.id });

    await expect(
      db.query.courses.findFirst({ where: { id: edition.id } }).then(foundRow),
    ).resolves.toMatchObject({ familyId: family.id });

    const retained = await candidate(source.id, anchor);
    await apply([{ id: anchor.id, model: "Course", unlinkEdition: edition.id }]);
    await linkResolvedCourseEdition({ courseId: edition.id });

    await expect(
      db.query.courses.findFirst({ where: { id: edition.id } }).then(foundRow),
    ).resolves.toMatchObject({ familyId: null });

    await expect(
      db.query.plans.findFirst({ where: { id: retained.id } }).then(foundRow),
    ).resolves.toHaveProperty("graph.editionCandidate", true);
  });
});
