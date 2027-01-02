import { randomUUID } from "node:crypto";
import { decideLibraryIdentity } from "@zoonk/ai/tasks/identity/library-identity-decision";
import { generateSearchTerms } from "@zoonk/ai/tasks/identity/library-search-terms";
import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { goalFixture, plannedSkills } from "@zoonk/testing/fixtures/goals";
import { libraryChapterFixture } from "@zoonk/testing/fixtures/library-chapters";
import {
  chapterLessonFixture,
  lessonSkillFixture,
  libraryLessonFixture,
} from "@zoonk/testing/fixtures/library-lessons";
import { aiOrganizationFixture } from "@zoonk/testing/fixtures/orgs";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { learnerSourceFixture, sourceFixture } from "@zoonk/testing/fixtures/sources";
import { studySessionFixture } from "@zoonk/testing/fixtures/study-sessions";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { normalizeString } from "@zoonk/utils/string";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { revalidateTag } from "next/cache";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { generatedProvenance } from "../../_test-utils/generated-provenance";
import { COURSE_LIST_CACHE_TAG, getCourseCacheTag, getCourseRouteCacheTag } from "../../cache/tags";
import { createGoalPath } from "../../plans/create-goal-plan";
import {
  getCandidateIds,
  holdUntilBothSearch,
  mockDecision,
  mockSearchTerms,
  mockSearchTermsFor,
  uniqueWord,
} from "../identity/_test-utils/identity-mocks";
import { MAX_IDENTITY_CANDIDATES } from "../identity/_utils/text-search-sql";
import { saveGoalSkills } from "./_test-utils/save-goal-skills";
import { outlineSkill, waitingGoal } from "./_test-utils/waiting-goals";
import {
  claimCourseOutline,
  findUntaughtSkills,
  finishCourseOutline,
  getCourseBandContext,
} from "./course-outline-state";
import { findOrCreateGoalCourse, findOrCreateLanguageCourse } from "./find-or-create-goal-course";
import { replanGoalsWaitingOnSkills } from "./replan-waiting-goals";
import { type OutlineChapter, saveOutlineChapter } from "./save-outline-chapter";

const provenance = generatedProvenance({ generatedAt: new Date() });

const scope = {
  generalGoal: "Learn physics",
  language: "en",
  ownerId: null,
  targetLanguage: null,
  teamId: null,
};

function outlineChapter(overrides: Partial<OutlineChapter> & { title: string }): OutlineChapter {
  return {
    description: `What ${overrides.title} covers`,
    lessons: [],
    objectives: ["Explain the idea"],
    skillKeys: [],
    tools: [],
    ...overrides,
  };
}

function outlineLesson(title: string, skills: string[]) {
  return {
    canDo: `Do ${title}`,
    description: `Why ${title} matters`,
    estimatedMinutes: 3,
    skills,
    title,
  };
}

function searchTermsCalls(): string[][] {
  return vi
    .mocked(generateSearchTerms)
    .mock.calls.map(([input]) =>
      input.subjects.map((subject) => `${subject.kind}:${subject.item.title}`),
    );
}

function mockReuseOf(ids: readonly string[]) {
  vi.mocked(decideLibraryIdentity).mockImplementation(({ candidates }) => {
    const reused = candidates.find((candidate) => ids.includes(candidate.id));

    return Promise.resolve({
      match: reused ? { id: reused.id, model: "test/jev", probability: 0.9 } : null,
      verdicts: [],
    });
  });
}

describe(saveGoalSkills, () => {
  beforeEach(() => {
    mockSearchTerms([uniqueWord()]);
    mockDecision(null);
  });

  it("writes a slice's search terms in one call and gives two slices saving a skill at once one row", async () => {
    const word = uniqueWord();

    const skills = ["Isolate a variable", "Graph a line", "Solve a system"].map((name, index) => ({
      area: "Math",
      course: "math",
      description: `${name} step by step`,
      estimatedLessons: 2,
      examWeight: null,
      key: `skill-${index}`,
      level: "beginner" as const,
      name: `${name} ${word}`,
      phase: 1,
      prerequisites: [],
      topics: [],
    }));

    holdUntilBothSearch();

    const [first, second] = await Promise.all([
      saveGoalSkills({ provenance, scope, skills }),
      saveGoalSkills({ provenance, scope, skills }),
    ]);

    expect(second).toStrictEqual(first);

    expect(searchTermsCalls()).toStrictEqual([
      skills.map((skill) => `skill:${skill.name}`),
      skills.map((skill) => `skill:${skill.name}`),
    ]);

    await expect(
      db.$count(
        tables.skills,
        matching.skills({ name: { in: skills.map((skill) => skill.name) } }),
      ),
    ).resolves.toBe(skills.length);
  });
});

describe(findOrCreateLanguageCourse, () => {
  it("gives two schools one course for classmates, listed under the adult course", async () => {
    await aiOrganizationFixture();
    const pair = { language: "pt", provenance, targetLanguage: "es" };
    const school = { ...pair, readerStage: "youngTeens" as const };

    const [first, second, adult] = await Promise.all([
      findOrCreateLanguageCourse(school),
      findOrCreateLanguageCourse(school),
      findOrCreateLanguageCourse(pair),
    ]);

    expect(first).toMatchObject({ id: second.id, listedAsId: adult.id, stage: "youngTeens" });
    expect(adult.stage).toBeNull();
  });
});

describe(findOrCreateGoalCourse, () => {
  beforeEach(() => {
    mockSearchTerms([uniqueWord()]);
    mockDecision(null);
  });

  it("reuses a shared course named differently for the same subject once the reuse decision agrees", async () => {
    const word = uniqueWord();
    const organization = await aiOrganizationFixture();

    const [existing] = await Promise.all([
      courseFixture({
        description: `Forces and motion ${word}`,
        organizationId: organization.id,
        title: "Newtonian mechanics",
      }),
      courseFixture({
        description: `Forces and motion ${word}`,
        language: "pt",
        organizationId: organization.id,
      }),
      courseFixture({ description: `Forces and motion ${word}`, title: "Someone's own mechanics" }),
    ]);

    mockSearchTerms([word]);
    const decision = mockDecision(existing.id);

    const result = await findOrCreateGoalCourse({
      format: "core",
      provenance,
      scope,
      title: `Classical mechanics ${uniqueWord()}`,
    });

    expect(result).toStrictEqual({ course: existing, created: false });
    expect(getCandidateIds(decision)).toStrictEqual([existing.id]);
  });

  it("offers a course by its shorter name ahead of wordier ones, and starts the one the catalog lists", async () => {
    const [name, common] = [uniqueWord(), uniqueWord()];
    const organization = await aiOrganizationFixture();
    const shared = { normalizedTitle: uniqueWord(), organizationId: organization.id };

    const [listed] = await Promise.all([
      courseFixture({ ...shared, description: null, title: name }),
      ...Array.from({ length: MAX_IDENTITY_CANDIDATES }, () =>
        courseFixture({
          ...shared,
          description: `${common} tools, ${common} language and ${common} projects`,
          title: `${uniqueWord()} ${common}`,
        }),
      ),
    ]);

    const title = `${name} ${common}`;
    mockSearchTerms([common, `${common} tools`, `${common} language`, `${common} projects`]);
    mockDecision(listed.id);

    const request = { format: "core" as const, provenance, scope, title };
    const found = { course: listed, created: false };

    await expect(findOrCreateGoalCourse(request)).resolves.toStrictEqual(found);

    await courseFixture({
      listedAsId: listed.id,
      normalizedTitle: normalizeString(title),
      organizationId: organization.id,
      title,
    });

    await expect(findOrCreateGoalCourse(request)).resolves.toStrictEqual(found);
  });

  it("gives two goals naming the same shared course at once one row", async () => {
    const title = `Mechanics ${uniqueWord()}`;

    const [first, second] = await Promise.all([
      findOrCreateGoalCourse({ format: "core", provenance, scope, title }),
      findOrCreateGoalCourse({ format: "core", provenance, scope, title }),
    ]);

    expect(first.course.id).toBe(second.course.id);

    expect([first.created, second.created].toSorted((a, b) => Number(a) - Number(b))).toStrictEqual(
      [false, true],
    );

    expect(first.course).toMatchObject({
      isPublished: false,
      outlineStatus: "pending",
      visibility: "public",
    });
  });

  it("keeps a private course apart from a shared one with the same title", async () => {
    const [user, title] = await Promise.all([
      userFixture(),
      Promise.resolve(`Mechanics ${uniqueWord()}`),
    ]);

    const [shared, owned] = await Promise.all([
      findOrCreateGoalCourse({ format: "core", provenance, scope, title }),
      findOrCreateGoalCourse({
        format: "personalized",
        provenance,
        scope: { ...scope, ownerId: user.id },
        title,
      }),
    ]);

    expect(owned.course.id).not.toBe(shared.course.id);

    expect(owned.course).toMatchObject({
      organizationId: null,
      userId: user.id,
      visibility: "private",
    });
  });
});

describe(saveOutlineChapter, () => {
  beforeEach(() => {
    mockSearchTerms([uniqueWord()]);
    mockDecision(null);
  });

  it("writes the chapter, its place, the goal skills it teaches, its tools and every lesson with its skills", async () => {
    const [course, goalSkill] = await Promise.all([
      courseFixture({ outlineStatus: "running" }),
      skillFixture(),
    ]);

    const word = uniqueWord();

    const chapter = outlineChapter({
      lessons: [
        outlineLesson(`Newton's first law ${word}`, [`Explain inertia ${word}`]),
        outlineLesson(`Net force ${word}`, [goalSkill.name, `Add force vectors ${word}`]),
      ],
      skillKeys: ["forces"],
      title: `Forces ${word}`,
      tools: [{ essential: false, name: "Python" }],
    });

    const context = {
      chapter,
      courseId: course.id,
      goalSkills: [
        {
          description: goalSkill.description,
          id: goalSkill.id,
          key: "forces",
          name: goalSkill.name,
        },
      ],
      level: "beginner" as const,
      position: 0,
      provenance,
      scope,
      workflowRunId: randomUUID(),
    };

    const saved = await saveOutlineChapter(context);
    const again = await saveOutlineChapter(context);

    expect(again).toStrictEqual({ ...saved, kept: true });

    const [placement, tags, lessons] = await Promise.all([
      db.query.courseChapters.findMany({ where: { courseId: course.id } }),
      db.query.chapterSkills.findMany({ where: { chapterId: saved.chapterId } }),
      db.query.lessons.findMany({
        columns: { spec: false, summary: false },
        where: { id: { in: [...saved.lessonIds] } },
        with: { skills: { orderBy: { createdAt: "asc" }, with: { skill: true } } },
      }),
    ]);

    expect(placement).toMatchObject([
      { chapterId: saved.chapterId, level: "beginner", position: 0 },
    ]);

    expect(tags.map((tag) => tag.skillId)).toStrictEqual([goalSkill.id]);
    expect(saved.lessonIds).toHaveLength(2);

    const netForce = lessons.find((lesson) => lesson.title === `Net force ${word}`);

    expect(netForce).toMatchObject({
      canDo: `Do Net force ${word}`,
      homeChapterId: saved.chapterId,
    });

    expect(netForce?.skills.map((entry) => entry.skillId)).toContain(goalSkill.id);

    await expect(
      db.query.chapters.findFirst({ where: { id: saved.chapterId } }).then(foundRow),
    ).resolves.toMatchObject({
      homeCourseId: course.id,
      outlineStatus: "completed",
      tools: [{ essential: false, name: "Python" }],
    });
  });

  it("searches only lessons with a known skill and resolves a skill named twice once", async () => {
    const [course, goalSkill] = await Promise.all([
      courseFixture({ outlineStatus: "running" }),
      skillFixture(),
    ]);

    const word = uniqueWord();
    const shared = `Read a force diagram ${word}`;
    const lessonTitles = [`Forces ${word}`, `Balanced forces ${word}`, `Friction ${word}`];

    const saved = await saveOutlineChapter({
      chapter: outlineChapter({
        lessons: [
          outlineLesson(lessonTitles[0] ?? "", [goalSkill.name, shared]),
          outlineLesson(lessonTitles[1] ?? "", [shared, `Add forces ${word}`]),
          outlineLesson(lessonTitles[2] ?? "", [`Explain friction ${word}`]),
        ],
        title: `Dynamics ${word}`,
      }),
      courseId: course.id,
      goalSkills: [
        {
          description: goalSkill.description,
          id: goalSkill.id,
          key: "forces",
          name: goalSkill.name,
        },
      ],
      level: "beginner",
      position: 0,
      provenance,
      scope,
      workflowRunId: randomUUID(),
    });

    const calls = searchTermsCalls();

    expect(calls[0]).toStrictEqual([`chapter:Dynamics ${word}`]);

    expect(calls).toHaveLength(3);

    expect(calls.slice(1)).toStrictEqual(
      expect.arrayContaining([
        [`lesson:${lessonTitles[0]}`],
        [`skill:${shared}`, `skill:Add forces ${word}`, `skill:Explain friction ${word}`],
      ]),
    );

    const [sharedSkills, lessons] = await Promise.all([
      db.query.skills.findMany({ where: { name: shared } }),
      db.query.lessons.findMany({
        columns: { spec: false, summary: false },
        where: { id: { in: [...saved.lessonIds] } },
        with: { skills: true },
      }),
    ]);

    const skillIdsOf = (title: string) =>
      lessons.find((lesson) => lesson.title === title)?.skills.map((entry) => entry.skillId);

    expect(sharedSkills).toHaveLength(1);
    expect(saved.lessonIds).toHaveLength(3);

    expect(skillIdsOf(lessonTitles[0] ?? "")).toStrictEqual(
      expect.arrayContaining([goalSkill.id, sharedSkills[0]?.id]),
    );

    expect(skillIdsOf(lessonTitles[1] ?? "")).toContain(sharedSkills[0]?.id);
  });

  it("keeps lessons that split one skill set apart, and finds each of them again", async () => {
    const course = await courseFixture({ outlineStatus: "running" });
    const word = uniqueWord();
    const shared = `Classify assessment types ${word}`;
    const titles = [`Ex officio ${word}`, `By declaration ${word}`, `Self-assessment ${word}`];

    const context = {
      chapter: outlineChapter({
        lessons: [
          ...titles.map((title) => outlineLesson(title, [shared])),
          outlineLesson(`Notice of assessment ${word}`, [`Check a tax notice ${word}`]),
        ],
        title: `Assessments ${word}`,
      }),
      courseId: course.id,
      goalSkills: [],
      level: "beginner" as const,
      position: 0,
      provenance,
      scope,
      workflowRunId: randomUUID(),
    };

    const saved = await saveOutlineChapter(context);
    const again = await saveOutlineChapter(context);

    expect(again).toStrictEqual({ ...saved, kept: true });

    const [lessons, sharedSkills] = await Promise.all([
      db.query.lessons.findMany({
        columns: { spec: false, summary: false },
        where: { id: { in: [...saved.lessonIds] } },
        with: { skills: true },
      }),
      db.query.skills.findMany({ where: { name: shared } }),
    ]);

    const titleOf = (id: string | undefined) => lessons.find((lesson) => lesson.id === id)?.title;

    expect(saved.lessonIds.map((id) => titleOf(id))).toStrictEqual([
      ...titles,
      `Notice of assessment ${word}`,
    ]);

    expect(sharedSkills).toHaveLength(1);

    expect(
      lessons
        .filter((lesson) => titles.includes(lesson.title))
        .map((lesson) => lesson.skills.map((entry) => entry.skillId)),
    ).toStrictEqual(titles.map(() => [sharedSkills[0]?.id]));
  });

  it("reuses a skill and a lesson the Library already has when search and the decision find them", async () => {
    const word = uniqueWord();

    const [course, skill, lesson] = await Promise.all([
      courseFixture({ outlineStatus: "running" }),
      skillFixture({ name: `Work out a ${word} gratuity` }),
      libraryLessonFixture({ title: `Tipping ${word}` }),
    ]);

    await lessonSkillFixture({ lessonId: lesson.id, skillId: skill.id });
    mockSearchTermsFor((subject) => (subject.kind === "chapter" ? [] : [word]));
    mockReuseOf([skill.id, lesson.id]);

    const outlined = {
      lesson: `Leave a tip ${uniqueWord()}`,
      skill: `Calculate a tip ${uniqueWord()}`,
    };

    const saved = await saveOutlineChapter({
      chapter: outlineChapter({
        lessons: [outlineLesson(outlined.lesson, [outlined.skill])],
        title: `Eating out ${uniqueWord()}`,
      }),
      courseId: course.id,
      goalSkills: [],
      level: "beginner",
      position: 0,
      provenance,
      scope,
      workflowRunId: randomUUID(),
    });

    expect(saved.lessonIds[0]).toBe(lesson.id);

    await expect(
      Promise.all([
        db.$count(tables.skills, eq(tables.skills.name, outlined.skill)),
        db.$count(tables.lessons, eq(tables.lessons.title, outlined.lesson)),
      ]),
    ).resolves.toStrictEqual([0, 0]);
  });

  it("closes a language chapter with the script's next reading lesson, then its own scene", async () => {
    mockSearchTerms([uniqueWord()]);
    mockDecision(null);

    const course = await courseFixture({ outlineStatus: "running", targetLanguage: "ru" });
    const closing = { ...outlineLesson("Closing", []), estimatedMinutes: 3 };

    const save = async (position: number) => {
      const word = uniqueWord();

      const saved = await saveOutlineChapter({
        chapter: outlineChapter({
          lessons: [
            outlineLesson(`Ask for a drink ${word}`, [`Order a drink ${word}`]),
            { ...closing, reading: true, title: `Read a menu ${word}` },
            { ...closing, scene: true, title: `Order and pay ${word}` },
          ],
          title: `At a café ${word}`,
        }),
        courseId: course.id,
        goalSkills: [],
        level: "beginner",
        position,
        provenance,
        scope: { ...scope, targetLanguage: "ru" },
        workflowRunId: randomUUID(),
      });

      const lessons = await db.query.lessons.findMany({
        columns: { id: true, identityKey: true },
        where: { id: { in: saved.lessonIds } },
        with: { skills: { columns: { skillId: true } } },
      });

      const inOrder = saved.lessonIds.map((id) => lessons.find((lesson) => lesson.id === id));

      return {
        keys: inOrder.slice(1).map((lesson) => lesson?.identityKey),
        practiced: inOrder.at(-1)?.skills,
        scene: `scene:${saved.chapterId}`,
        taught: inOrder[0]?.skills,
      };
    };

    const second = await save(1);

    expect(second.keys).toStrictEqual(["alphabet:ru-Cyrl:2", second.scene]);
    expect(second.practiced).toStrictEqual(second.taught);

    // Cyrillic is all taught by the fourth chapter.
    const fifth = await save(4);

    expect(fifth.keys).toStrictEqual([fifth.scene]);
  });

  it("keeps a school's words, reading and scene out of the adult course for the same pair", async () => {
    const { id: courseId } = await courseFixture({
      format: "language",
      stage: "youngTeens",
      targetLanguage: "ru",
    });

    const word = uniqueWord();

    const saved = await saveOutlineChapter({
      chapter: outlineChapter({
        lessons: [
          outlineLesson("Meet a classmate", ["Say hello"]),
          { ...outlineLesson("Read a name", []), reading: true },
          { ...outlineLesson("Meet everyone", []), scene: true },
        ],
        title: "First day",
      }),
      courseId,
      goalSkills: [],
      keys: { chapter: word, skill: (name) => word + name },
      level: "beginner",
      position: 0,
      provenance,
      scope: { ...scope, generalGoal: null, readerStage: "youngTeens", targetLanguage: "ru" },
      workflowRunId: randomUUID(),
    });

    const lessons = await db.query.lessons.findMany({
      columns: { identityKey: true, stage: true },
      where: { id: { in: saved.lessonIds } },
    });

    expect(lessons.map(({ stage }) => stage)).toStrictEqual([
      "youngTeens",
      "youngTeens",
      "youngTeens",
    ]);

    expect(lessons.map(({ identityKey }) => identityKey)).toContain(
      "alphabet:youngTeens:ru-Cyrl:1",
    );
  });

  it("writes no search terms for a private course's chapter", async () => {
    const user = await userFixture();

    const course = await courseFixture({
      outlineStatus: "running",
      userId: user.id,
      visibility: "private",
    });

    const word = uniqueWord();

    const saved = await saveOutlineChapter({
      chapter: outlineChapter({
        lessons: [outlineLesson(`Vectors ${word}`, [`Add vectors ${word}`])],
        title: `Motion ${word}`,
      }),
      courseId: course.id,
      goalSkills: [],
      level: "beginner",
      position: 0,
      provenance,
      scope: { ...scope, ownerId: user.id },
      workflowRunId: randomUUID(),
    });

    expect(saved.lessonIds).toHaveLength(1);
    expect(generateSearchTerms).not.toHaveBeenCalled();
  });

  it("keeps the lessons of a chapter another outline already wrote", async () => {
    const word = uniqueWord();

    const existing = await libraryChapterFixture({
      outlineStatus: "completed",
      title: `Energy ${word}`,
    });

    const [course, lesson] = await Promise.all([courseFixture(), libraryLessonFixture()]);

    await chapterLessonFixture({ chapterId: existing.id, lessonId: lesson.id });
    mockSearchTerms([word]);
    mockDecision(existing.id);

    const saved = await saveOutlineChapter({
      chapter: outlineChapter({
        lessons: [outlineLesson("Something else", ["Other skill"])],
        title: `Energy ${word}`,
      }),
      courseId: course.id,
      goalSkills: [],
      level: "beginner",
      position: 3,
      provenance,
      scope,
      workflowRunId: randomUUID(),
    });

    expect(saved).toStrictEqual({ chapterId: existing.id, kept: false, lessonIds: [lesson.id] });
  });
});

describe("course outline state", () => {
  it("counts only chapters without tools as teaching an exam answered without them", async () => {
    const audio = [{ essential: true, name: "Audio editor (Audacity)" }];

    const [byConcept, byToolLesson, byToolChapter, course] = await Promise.all([
      skillFixture(),
      skillFixture(),
      skillFixture(),
      courseFixture(),
    ]);

    const [concepts, practice] = await Promise.all([
      libraryChapterFixture(),
      libraryChapterFixture({ tools: audio }),
    ]);

    const [conceptLesson, practiceLesson] = await Promise.all([
      libraryLessonFixture(),
      libraryLessonFixture(),
    ]);

    await Promise.all([
      db.insert(tables.courseChapters).values([
        { chapterId: concepts.id, courseId: course.id, level: "beginner", position: 0 },
        { chapterId: practice.id, courseId: course.id, level: "beginner", position: 1 },
      ]),
      chapterLessonFixture({ chapterId: concepts.id, lessonId: conceptLesson.id }),
      chapterLessonFixture({ chapterId: practice.id, lessonId: practiceLesson.id }),
      db.insert(tables.lessonSkills).values([
        { lessonId: conceptLesson.id, skillId: byConcept.id },
        { lessonId: practiceLesson.id, skillId: byToolLesson.id },
      ]),
      db.insert(tables.chapterSkills).values({ chapterId: practice.id, skillId: byToolChapter.id }),
    ]);

    const skillIds = [byConcept.id, byToolLesson.id, byToolChapter.id];

    await expect(
      findUntaughtSkills({ courseId: course.id, ownerId: null, skillIds }),
    ).resolves.toStrictEqual([]);

    await expect(
      findUntaughtSkills({ courseId: course.id, ownerId: null, skillIds, withToolChapters: false }),
    ).resolves.toStrictEqual([byToolLesson.id, byToolChapter.id]);
  });

  it("reopens a written outline for a later goal's missing skills and lists the course once written", async () => {
    const course = await courseFixture({ outlineStatus: "pending", visibility: "public" });
    const first = randomUUID();
    const second = randomUUID();

    await expect(claimCourseOutline({ courseId: course.id, workflowRunId: first })).resolves.toBe(
      "claimed",
    );

    await expect(claimCourseOutline({ courseId: course.id, workflowRunId: second })).resolves.toBe(
      "running",
    );

    await finishCourseOutline({ courseId: course.id, status: "completed", workflowRunId: first });

    await expect(
      db.query.courses.findFirst({ where: { id: course.id } }).then(foundRow),
    ).resolves.toMatchObject({ isPublished: true, outlineStatus: "completed" });

    await expect(claimCourseOutline({ courseId: course.id, workflowRunId: second })).resolves.toBe(
      "claimed",
    );
  });

  it("expires a listed course's page, address and catalog", async () => {
    const organization = await aiOrganizationFixture();

    const course = await courseFixture({
      organizationId: organization.id,
      outlineStatus: "pending",
      visibility: "public",
    });

    const runId = randomUUID();

    await claimCourseOutline({ courseId: course.id, workflowRunId: runId });
    await finishCourseOutline({ courseId: course.id, status: "completed", workflowRunId: runId });

    const expired = vi.mocked(revalidateTag).mock.calls.map(([tag]) => tag);

    expect(expired).toStrictEqual(
      expect.arrayContaining([
        getCourseCacheTag(course.id),
        COURSE_LIST_CACHE_TAG,
        getCourseRouteCacheTag({ brandSlug: organization.slug, courseSlug: course.slug }),
      ]),
    );
  });

  it("gives the next free position in a band and every chapter title of the course", async () => {
    const [course, beginner, advanced] = await Promise.all([
      courseFixture({ title: "Physics" }),
      libraryChapterFixture({ title: "Motion" }),
      libraryChapterFixture({ level: "advanced", title: "Fields" }),
    ]);

    await Promise.all([
      db
        .insert(tables.courseChapters)
        .values({ chapterId: beginner.id, courseId: course.id, level: "beginner", position: 2 }),
      db
        .insert(tables.courseChapters)
        .values({ chapterId: advanced.id, courseId: course.id, level: "advanced", position: 0 }),
    ]);

    const context = await getCourseBandContext({ courseId: course.id, level: "beginner" });

    expect(context.nextPosition).toBe(3);
    expect(context.chapterTitles.toSorted()).toStrictEqual(["Fields", "Motion"]);

    await expect(
      getCourseBandContext({ courseId: course.id, level: "intermediate" }),
    ).resolves.toMatchObject({ material: null, nextPosition: 0, product: null });
  });

  it("gives a private course built from the learner's notes those notes, whole", async () => {
    const user = await userFixture();
    const notes = "Resumo para a prova: A CÉLULA. Não cai divisão celular.";

    const [course, shared, source] = await Promise.all([
      courseFixture({ title: "Biologia celular", userId: user.id, visibility: "private" }),
      courseFixture({ title: "Biologia celular", visibility: "public" }),
      sourceFixture({
        extractedText: notes,
        kind: "upload",
        title: "Resumo da prova",
        visibility: "private",
      }),
    ]);

    const goal = await goalFixture({ kind: "exam", primaryCourseId: course.id, userId: user.id });

    await learnerSourceFixture({ goalId: goal.id, sourceId: source.id, userId: user.id });

    const context = await getCourseBandContext({ courseId: course.id, level: "intermediate" });

    expect(context.material).toContain(notes);

    await expect(
      getCourseBandContext({ courseId: shared.id, level: "intermediate" }),
    ).resolves.toMatchObject({ material: null });
  });
});

const NOW = new Date("2020-09-28T12:00:00Z");

describe(replanGoalsWaitingOnSkills, () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
    mockSearchTerms([uniqueWord()]);
    mockDecision(null);
  });

  it("replaces a skill's stand-in with its outlined lessons, in chapter order, leaving today's session in place", async () => {
    const [first, second] = await Promise.all([skillFixture(), skillFixture()]);
    const { goal } = await waitingGoal(first, second);
    const today = getDateInTimeZone({ date: new Date(), timeZone: "UTC" });

    const planned = await studySessionFixture({
      goalId: goal.id,
      localDate: today,
      userId: goal.userId,
    });

    const lessonIds = await outlineSkill(first);

    await expect(replanGoalsWaitingOnSkills({ skillIds: [first.id] })).resolves.toStrictEqual({
      failedGoalIds: [],
      goalIds: [goal.id],
    });

    const items = await db.query.planItems.findMany({
      orderBy: { position: "asc" },
      where: { kind: "lesson", plan: { goalId: goal.id } },
    });

    const ofSkill = (skillId: string) =>
      items.flatMap((item) => (item.skillId === skillId ? [item.lessonId ?? item.skillId] : []));

    expect(items).toHaveLength(lessonIds.length + 1);
    expect(ofSkill(first.id)).toStrictEqual(lessonIds);
    expect(ofSkill(second.id)).toStrictEqual([second.id]);
    expect(items.slice(0, 2).every((item) => item.skillId === first.id)).toBe(true);

    await expect(
      db.query.studySessions.findFirst({ where: { id: planned.id } }),
    ).resolves.toBeDefined();
  });

  it("keeps today's session and the plan's version when re-planning a goal changes nothing", async () => {
    const skill = await skillFixture();
    const { goal } = await waitingGoal(skill);
    const today = getDateInTimeZone({ date: new Date(), timeZone: "UTC" });

    const planned = await studySessionFixture({
      goalId: goal.id,
      localDate: today,
      userId: goal.userId,
    });

    const before = foundRow(await db.query.plans.findFirst({ where: { goalId: goal.id } }));

    await expect(
      replanGoalsWaitingOnSkills({ goalIds: [goal.id], skillIds: [] }),
    ).resolves.toStrictEqual({ failedGoalIds: [], goalIds: [goal.id] });

    const after = foundRow(await db.query.plans.findFirst({ where: { goalId: goal.id } }));

    expect(after.version).toBe(before.version);

    await expect(
      db.query.studySessions.findFirst({ where: { id: planned.id } }),
    ).resolves.toBeDefined();
  });

  it("re-plans a goal re-planned from the band's first chapter again, so its later chapters' lessons join", async () => {
    const user = await userFixture();

    const [goal, skill] = await Promise.all([
      goalFixture({
        details: { answered: ["purpose", "level", "targetDate", "buddy", "placement", "schedule"] },
        userId: user.id,
      }),
      skillFixture(),
    ]);

    const today = getDateInTimeZone({ date: new Date(), timeZone: "UTC" });

    const goalSkills = [
      { description: skill.description, id: skill.id, key: "only", name: skill.name },
    ];

    await db
      .insert(tables.plans)
      .values({ goalId: goal.id, settings: { startDate: today.toISOString().slice(0, 10) } });

    await createGoalPath({
      goalId: goal.id,
      graph: { skills: plannedSkills([{ ...skill, lessons: 4 }]) },
    });

    const course = await courseFixture({ outlineStatus: "running" });

    const saveChapter = (position: number) => {
      const word = uniqueWord();

      return saveOutlineChapter({
        chapter: outlineChapter({
          lessons: [outlineLesson(`Part ${word}`, [`Skill ${word}`])],
          skillKeys: ["only"],
          title: `Chapter ${word}`,
        }),
        courseId: course.id,
        goalSkills,
        level: "beginner",
        position,
        provenance,
        scope,
        workflowRunId: randomUUID(),
      });
    };

    const first = await saveChapter(0);
    const partway = await replanGoalsWaitingOnSkills({ skillIds: [skill.id] });
    const second = await saveChapter(1);

    await expect(
      replanGoalsWaitingOnSkills({ goalIds: partway.goalIds, skillIds: [skill.id] }),
    ).resolves.toStrictEqual({ failedGoalIds: [], goalIds: [goal.id] });

    const items = await db.query.planItems.findMany({
      orderBy: { position: "asc" },
      where: { kind: "lesson", plan: { goalId: goal.id } },
    });

    expect(items.map((item) => item.lessonId)).toStrictEqual([
      ...first.lessonIds,
      ...second.lessonIds,
    ]);
  });
});
