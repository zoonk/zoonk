import { prisma } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { libraryChapterFixture } from "@zoonk/testing/fixtures/library-chapters";
import { lessonSkillFixture, libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { aiOrganizationFixture } from "@zoonk/testing/fixtures/orgs";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { buildSkillIdentityKey } from "@zoonk/utils/identity-key";
import { normalizeString } from "@zoonk/utils/string";
import { describe, expect, it } from "vitest";
import { saveGoalSkills } from "../curriculum/_test-utils/save-goal-skills";
import { getGraphCourseScope } from "../curriculum/curriculum-scope";
import { findOrCreateGoalCourse } from "../curriculum/find-or-create-goal-course";
import { getWarmUpKey } from "../warm-ups/warm-up-key";
import { mockDecision, mockSearchTerms, uniqueWord } from "./_test-utils/identity-mocks";
import { toTextSearch } from "./_utils/text-search-sql";
import { getChapterIdentitySearch } from "./kinds/chapter-identity";
import { getCourseIdentitySearch } from "./kinds/course-identity";
import { getLessonIdentitySearch } from "./kinds/lesson-identity";
import { getSkillIdentitySearch } from "./kinds/skill-identity";

const general = { language: "en", ownerId: null, targetLanguage: null };
const practitioner = { ...general, audience: "practitioner" as const };

describe("audience-scoped reuse", () => {
  it("keeps general courses, skills, chapters and lessons out of practitioner lookups", async () => {
    const organization = await aiOrganizationFixture();
    const title = `Diagnostic approach ${uniqueWord()}`;
    const search = toTextSearch({ language: "en", terms: [title] });

    if (!search) {
      throw new Error("Expected a searchable title");
    }

    const courseRequest = { kind: "course" as const, title };
    const skillRequest = { description: title, kind: "skill" as const, name: title };

    const [course, skill] = await Promise.all([
      courseFixture({
        normalizedTitle: normalizeString(title),
        organizationId: organization.id,
        title,
      }),
      skillFixture({
        identityKey: getSkillIdentitySearch({ ...general, ...skillRequest }).identityKey,
        name: title,
      }),
    ]);

    const chapterRequest = {
      course,
      description: title,
      kind: "chapter" as const,
      level: "beginner" as const,
      objectives: [],
      title,
    };

    const lessonRequest = {
      course,
      description: title,
      kind: "lesson" as const,
      level: "beginner" as const,
      skills: [{ id: skill.id, name: skill.name }],
      title,
    };

    const chapter = await libraryChapterFixture({
      homeCourseId: course.id,
      identityKey: getChapterIdentitySearch({ ...general, ...chapterRequest }).identityKey,
      title,
    });

    const lesson = await libraryLessonFixture({
      homeChapterId: chapter.id,
      identityKey: getLessonIdentitySearch({ ...general, ...lessonRequest }).identityKey,
      title,
    });

    await lessonSkillFixture({ lessonId: lesson.id, skillId: skill.id });

    const pairs = [
      [
        course,
        getCourseIdentitySearch({ ...general, ...courseRequest }),
        getCourseIdentitySearch({ ...practitioner, ...courseRequest }),
      ],
      [
        skill,
        getSkillIdentitySearch({ ...general, ...skillRequest }),
        getSkillIdentitySearch({ ...practitioner, ...skillRequest }),
      ],
      [
        chapter,
        getChapterIdentitySearch({ ...general, ...chapterRequest }),
        getChapterIdentitySearch({ ...practitioner, ...chapterRequest }),
      ],
      [
        lesson,
        getLessonIdentitySearch({ ...general, ...lessonRequest }),
        getLessonIdentitySearch({ ...practitioner, ...lessonRequest }),
      ],
    ] as const;

    await Promise.all(
      pairs.map(async ([row, generalSearch, practitionerSearch]) => {
        await expect(generalSearch.findExact()).resolves.toBe(row.id);
        await expect(generalSearch.findCandidateIds(search)).resolves.toContain(row.id);
        await expect(practitionerSearch.findExact()).resolves.toBeNull();
        await expect(practitionerSearch.findCandidateIds(search)).resolves.not.toContain(row.id);
      }),
    );
  });

  it("shares practitioner content across learners and reuses general prerequisites in a mixed graph", async () => {
    const organization = await aiOrganizationFixture();
    const title = `Reproductive medicine ${uniqueWord()}`;
    const statistics = `Statistics ${uniqueWord()}`;

    const [generalMedicine, generalStatistics, statisticsSkill] = await Promise.all([
      courseFixture({
        normalizedTitle: normalizeString(title),
        organizationId: organization.id,
        title,
      }),
      courseFixture({
        normalizedTitle: normalizeString(statistics),
        organizationId: organization.id,
        title: statistics,
      }),
      skillFixture({
        identityKey: buildSkillIdentityKey({ name: statistics, targetLanguage: null }),
        name: statistics,
      }),
    ]);

    const scope = { ...practitioner, generalGoal: title };
    const medicine = { countrySpecific: false, key: "medicine", practitioner: true };
    const prerequisite = { countrySpecific: false, key: "statistics", practitioner: false };

    const provenance = {
      generatedAt: new Date().toISOString(),
      model: "test/model",
      promptVersion: "test",
      runId: crypto.randomUUID(),
    };

    const medicineRequest = {
      format: "core" as const,
      provenance,
      scope: getGraphCourseScope({ course: medicine, scope }),
      searchTerms: [title],
      title,
    };

    mockDecision(generalMedicine.id);
    mockSearchTerms([title]);
    const firstCourse = await findOrCreateGoalCourse(medicineRequest);
    const nextProvenance = { ...provenance, runId: crypto.randomUUID() };

    const secondCourse = await findOrCreateGoalCourse({
      ...medicineRequest,
      provenance: nextProvenance,
    });

    const reusedStatistics = await findOrCreateGoalCourse({
      ...medicineRequest,
      scope: getGraphCourseScope({ course: prerequisite, scope }),
      title: statistics,
    });

    expect(firstCourse).toMatchObject({ course: { audience: "practitioner" }, created: true });
    expect(secondCourse).toMatchObject({ course: { id: firstCourse.course.id }, created: false });

    expect(reusedStatistics).toMatchObject({
      course: { id: generalStatistics.id },
      created: false,
    });

    const skill = {
      area: title,
      description: "Choose a diagnostic test",
      estimatedLessons: 1,
      examWeight: null,
      level: "beginner" as const,
      outcome: true,
      phase: 1,
      prerequisites: [],
      topics: [],
    };

    const input = {
      courses: [medicine, prerequisite],
      provenance,
      scope,
      skills: [
        { ...skill, course: medicine.key, key: medicine.key, name: title },
        {
          ...skill,
          course: prerequisite.key,
          key: prerequisite.key,
          libraryId: statisticsSkill.id,
          name: statistics,
        },
      ],
    };

    const first = await saveGoalSkills(input);
    const second = await saveGoalSkills({ ...input, provenance: nextProvenance });

    expect(first).toMatchObject({ statistics: statisticsSkill.id });

    await expect(prisma.skill.findUnique({ where: { id: first.medicine } })).resolves.toMatchObject(
      { audience: "practitioner" },
    );

    expect(second).toStrictEqual(first);
  });

  it("preserves the existing keys for general content", () => {
    const title = "Clinical epidemiology";
    const scope = { ...general, audience: null };
    const key = buildSkillIdentityKey({ name: title, targetLanguage: null });

    expect(getCourseIdentitySearch({ ...scope, kind: "course", title }).identityKey).toBe(
      "clinical epidemiology",
    );

    expect(
      getSkillIdentitySearch({ ...scope, description: title, kind: "skill", name: title })
        .identityKey,
    ).toBe(key);

    expect(getWarmUpKey({ ...scope, generalGoal: title, kind: "learn" })).toBe(`learn:${key}`);

    expect(getWarmUpKey({ ...practitioner, generalGoal: title, kind: "learn" })).toBe(
      `practitioner:learn:${key}`,
    );
  });
});
