import { generateCourseDetails } from "@zoonk/ai/tasks/courses/course-details";
import { db, foundRow } from "@zoonk/db";
import { courseCategoryFixture, courseFixture } from "@zoonk/testing/fixtures/courses";
import { aiOrganizationFixture, organizationFixture } from "@zoonk/testing/fixtures/orgs";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { getLanguageName } from "@zoonk/utils/languages";
import { revalidateTag } from "next/cache";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { COURSE_LIST_CACHE_TAG, getCourseCacheTag } from "../../cache/tags";
import { blueprintStructure, subject } from "../exams/_test-utils/exam-structure";
import { details, outlinedCourse, provenance } from "./_test-utils/course-details";
import { listCoursesWithoutSearchText, writeCourseDetails } from "./course-details";

const storedLandingPage = {
  audience: ["Nurses"],
  outcomes: ["Read a lab result"],
  valueProposition: "Read lab results.",
};

async function readCourse(courseId: string) {
  return db.query.courses
    .findFirst({ where: { id: courseId }, with: { categories: { orderBy: { category: "asc" } } } })
    .then(foundRow);
}

function examReading(name: string, attrs?: Parameters<typeof examBlueprintFixture>[0]) {
  return examBlueprintFixture({
    ...attrs,
    structure: blueprintStructure({
      subjects: [subject(name, { topics: ["Finding the main idea"] })],
    }),
  });
}

/** An exam's page, whose copy is written from what its notices list. */
async function examCourse(attrs: Parameters<typeof courseFixture>[0]) {
  const { examId } = await examReading("Reading", { role: "Auditor" });
  return courseFixture({ detailsRunId: "run", ...attrs, examId, format: "exam" });
}

describe(writeCourseDetails, () => {
  beforeEach(() => {
    vi.mocked(generateCourseDetails).mockResolvedValue({ data: details, provenance } as Awaited<
      ReturnType<typeof generateCourseDetails>
    >);
  });

  it("keeps older landing-copy provenance when filling only metadata", async () => {
    const promptVersion = "older-landing-copy";

    const course = await outlinedCourse({
      detailsPromptVersion: promptVersion,
      landingPage: storedLandingPage,
    });

    await expect(writeCourseDetails({ courseId: course.id })).resolves.toBe("written");

    const stored = await readCourse(course.id);

    expect(stored).toMatchObject({
      description: details.description,
      detailsGeneratedAt: null,
      detailsPromptVersion: promptVersion,
      detailsRunId: null,
      landingPage: storedLandingPage,
    });

    expect(stored.categories.map((item) => item.category)).toStrictEqual(["health", "science"]);
  });

  it("gives a page written before search titles only its search text, keeping staff's copy", async () => {
    const organization = await aiOrganizationFixture();

    const course = await outlinedCourse({
      description: "What a blood test says.",
      isPublished: true,
      landingPage: storedLandingPage,
      organizationId: organization.id,
      visibility: "public",
    });

    const neverOutlined = await courseFixture({
      isPublished: true,
      landingPage: storedLandingPage,
      organizationId: organization.id,
      visibility: "public",
    });

    await courseCategoryFixture({ category: "health", courseId: course.id });

    const owed = await listCoursesWithoutSearchText();

    expect(owed).toContain(course.id);
    expect(owed).not.toContain(neverOutlined.id);
    await expect(writeCourseDetails({ courseId: course.id })).resolves.toBe("written");

    await expect(readCourse(course.id)).resolves.toMatchObject({
      description: "What a blood test says.",
      landingPage: { ...storedLandingPage, search: details.landingPage.search },
    });

    await expect(listCoursesWithoutSearchText()).resolves.not.toContain(course.id);
    await expect(writeCourseDetails({ courseId: course.id })).resolves.toBe("skipped");
  });

  it("writes the description, landing copy and categories of a new shared course from its outline", async () => {
    const course = await outlinedCourse();

    await expect(writeCourseDetails({ courseId: course.id })).resolves.toBe("written");

    const stored = await readCourse(course.id);

    expect(stored).toMatchObject({
      description: details.description,
      detailsGeneratedAt: new Date(provenance.generatedAt),
      detailsModel: provenance.model,
      detailsPromptVersion: provenance.promptVersion,
      detailsRunId: provenance.runId,
      landingPage: details.landingPage,
    });

    expect(stored.runId).not.toBe(provenance.runId);
    expect(stored.categories.map((item) => item.category)).toStrictEqual(["health", "science"]);

    expect(vi.mocked(generateCourseDetails).mock.calls[0]?.[0]).toMatchObject({
      chapters: [
        { description: "How antibodies find germs", level: "overview", title: "Antibodies" },
      ],
      courseTitle: "Immunology",
      language: "en",
      targetLanguage: null,
    });

    expect(revalidateTag).toHaveBeenCalledWith(getCourseCacheTag(course.id), { expire: 0 });
    expect(revalidateTag).toHaveBeenCalledWith(COURSE_LIST_CACHE_TAG, { expire: 0 });
  });

  it("keeps what a course found through identity already has and fills only the rest", async () => {
    const course = await outlinedCourse({
      description: "A course people already know",
      landingPage: storedLandingPage,
    });

    await writeCourseDetails({ courseId: course.id });

    const stored = await readCourse(course.id);

    expect(stored).toMatchObject({
      description: "A course people already know",
      landingPage: storedLandingPage,
    });

    expect(stored.categories.map((item) => item.category)).toStrictEqual(["health", "science"]);
  });

  it("replaces the page of a course from before learning v2 all at once, and never again", async () => {
    const organization = await aiOrganizationFixture();

    const course = await outlinedCourse({
      description: "The old description",
      landingPage: storedLandingPage,
      organizationId: organization.id,
      runId: null,
    });

    await courseCategoryFixture({ category: "arts", courseId: course.id });
    await writeCourseDetails({ courseId: course.id });

    const stored = await readCourse(course.id);

    expect(stored).toMatchObject({
      description: details.description,
      landingPage: details.landingPage,
    });

    expect(stored.categories.map((item) => item.category)).toStrictEqual(["health", "science"]);
    await expect(writeCourseDetails({ courseId: course.id })).resolves.toBe("skipped");
  });

  it("lists a language course under languages whatever the model says", async () => {
    const course = await outlinedCourse({ targetLanguage: "es", title: "Espanhol" });

    await writeCourseDetails({ courseId: course.id });

    const stored = await readCourse(course.id);

    expect(stored.description).toBe(details.description);
    expect(stored.categories.map((item) => item.category)).toStrictEqual(["languages"]);
  });

  it("needs no model for a language course that only lacks its category", async () => {
    const course = await outlinedCourse({
      description: "Spanish for real conversations",
      landingPage: storedLandingPage,
      targetLanguage: "es",
    });

    await writeCourseDetails({ courseId: course.id });

    const stored = await readCourse(course.id);

    expect(generateCourseDetails).not.toHaveBeenCalled();
    expect(stored.categories.map((item) => item.category)).toStrictEqual(["languages"]);
    expect(stored.detailsRunId).toBeNull();
  });

  it("lists an exam's courses on a foreign language as the language's own course, made once if nobody started it", async () => {
    const organization = await aiOrganizationFixture();
    // A pair of its own, so the courses other tests save never show up here.
    const language = "eu";
    const targetLanguage = "fo";

    vi.mocked(generateCourseDetails).mockResolvedValue({
      data: { ...details, categories: ["languages"], foreignLanguage: targetLanguage },
      provenance,
    } as Awaited<ReturnType<typeof generateCourseDetails>>);

    const courses = await Promise.all([
      outlinedCourse({ language, organizationId: organization.id }),
      outlinedCourse({ language, organizationId: organization.id, targetLanguage }),
    ]);

    await Promise.all(courses.map((course) => writeCourseDetails({ courseId: course.id })));

    const [own, ...copies] = await db.query.courses.findMany({
      where: { format: "language", language, targetLanguage },
    });

    const stored = await Promise.all(courses.map((course) => readCourse(course.id)));

    expect(copies).toStrictEqual([]);

    expect(own).toMatchObject({
      format: "language",
      isPublished: false,
      title: getLanguageName({ targetLanguage, userLanguage: language }),
    });

    expect(stored.map((course) => course.listedAsId)).toStrictEqual([own?.id, own?.id]);

    expect(stored.map((course) => course.categories.map((item) => item.category))).toStrictEqual([
      ["languages"],
      ["languages"],
    ]);
  });

  it("keeps a company's course on a language and a whole exam's listed as themselves", async () => {
    const [brand, library] = await Promise.all([
      organizationFixture({ kind: "brand" }),
      aiOrganizationFixture(),
    ]);

    vi.mocked(generateCourseDetails).mockResolvedValue({
      data: { ...details, categories: ["languages"], foreignLanguage: "es" },
      provenance,
    } as Awaited<ReturnType<typeof generateCourseDetails>>);

    const courses = await Promise.all([
      outlinedCourse({ organizationId: brand.id }),
      examCourse({ organizationId: library.id }),
    ]);

    await Promise.all(courses.map((course) => writeCourseDetails({ courseId: course.id })));
    const stored = await Promise.all(courses.map((course) => readCourse(course.id)));

    expect(stored.map((course) => course.listedAsId)).toStrictEqual([null, null]);
  });

  it("lists a whole language exam under exams alone, without a model", async () => {
    const course = await examCourse({
      description: "IELTS, part by part",
      landingPage: storedLandingPage,
      runId: null,
      targetLanguage: "en",
      title: "IELTS",
    });

    await writeCourseDetails({ courseId: course.id });

    const stored = await readCourse(course.id);

    expect(generateCourseDetails).not.toHaveBeenCalled();
    expect(stored.categories.map((item) => item.category)).toStrictEqual(["exams"]);
  });

  it("writes an exam's page again from every job once another one was read", async () => {
    const page = await examCourse({
      description: "An auditor's page",
      detailsRunId: null,
      landingPage: storedLandingPage,
    });

    await examReading("Writing", { examId: page.examId ?? "", role: "Analyst" });

    await expect(writeCourseDetails({ courseId: page.id })).resolves.toBe("written");

    const [written] = vi.mocked(generateCourseDetails).mock.calls;

    expect(written?.[0].chapters.map(({ level, title }) => ({ level, title }))).toStrictEqual([
      { level: "Auditor", title: "Reading" },
      { level: "Analyst", title: "Writing" },
    ]);

    await expect(readCourse(page.id)).resolves.toMatchObject({
      description: details.description,
      detailsRunId: provenance.runId,
    });
  });

  it("keeps a landing page stored in an older shape", async () => {
    const course = await outlinedCourse({
      description: "A complete course",
      landingPage: { headline: "An older page" },
    });

    await courseCategoryFixture({ category: "math", courseId: course.id });

    await expect(writeCourseDetails({ courseId: course.id })).resolves.toBe("skipped");
    expect(generateCourseDetails).not.toHaveBeenCalled();
  });

  it("skips private courses and courses without an outline yet", async () => {
    const [privateCourse, emptyCourse] = await Promise.all([
      outlinedCourse({ visibility: "private" }),
      courseFixture(),
    ]);

    await expect(writeCourseDetails({ courseId: privateCourse.id })).resolves.toBe("skipped");
    await expect(writeCourseDetails({ courseId: emptyCourse.id })).resolves.toBe("skipped");

    const stored = await readCourse(privateCourse.id);

    expect(generateCourseDetails).not.toHaveBeenCalled();
    expect(stored.description).toBeNull();
    expect(stored.categories).toStrictEqual([]);
  });
});
