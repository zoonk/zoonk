import { generateCourseDetails } from "@zoonk/ai/tasks/courses/course-details";
import { db, foundRow } from "@zoonk/db";
import { courseCategoryFixture, courseFixture } from "@zoonk/testing/fixtures/courses";
import { aiOrganizationFixture, organizationFixture } from "@zoonk/testing/fixtures/orgs";
import { getLanguageName } from "@zoonk/utils/languages";
import { revalidateTag } from "next/cache";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { COURSE_LIST_CACHE_TAG, getCourseCacheTag } from "../../cache/tags";
import { details, outlinedCourse, provenance } from "./_test-utils/course-details";
import { writeCourseDetails } from "./course-details";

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
    const course = await outlinedCourse({
      description: "The old description",
      landingPage: storedLandingPage,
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
      outlinedCourse({ format: "exam", organizationId: library.id }),
    ]);

    await Promise.all(courses.map((course) => writeCourseDetails({ courseId: course.id })));
    const stored = await Promise.all(courses.map((course) => readCourse(course.id)));

    expect(stored.map((course) => course.listedAsId)).toStrictEqual([null, null]);
  });

  it("lists a whole language exam under exams alone, without a model", async () => {
    const course = await outlinedCourse({
      description: "IELTS, part by part",
      format: "exam",
      landingPage: storedLandingPage,
      targetLanguage: "en",
      title: "IELTS",
    });

    await writeCourseDetails({ courseId: course.id });

    const stored = await readCourse(course.id);

    expect(generateCourseDetails).not.toHaveBeenCalled();
    expect(stored.categories.map((item) => item.category)).toStrictEqual(["exams"]);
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
