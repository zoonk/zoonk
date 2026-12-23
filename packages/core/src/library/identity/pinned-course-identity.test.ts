import { type Course } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import {
  courseChapterFixture,
  libraryChapterFixture,
} from "@zoonk/testing/fixtures/library-chapters";
import {
  chapterLessonFixture,
  libraryLessonFixture,
} from "@zoonk/testing/fixtures/library-lessons";
import { brandFixture, productFixture } from "@zoonk/testing/fixtures/products";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { describe, expect, it } from "vitest";
import {
  getCandidateIds,
  mockDecision,
  mockSearchTerms,
  uniqueWord,
} from "./_test-utils/identity-mocks";
import { type IdentityCourse } from "./_utils/identity-requests";
import { resolveLibraryIdentity } from "./resolve-library-identity";

async function productCourses() {
  const brand = await brandFixture();
  const product = await productFixture({ organizationId: brand.id });
  const home = { organizationId: brand.id, productId: product.id };

  const [main, pinned, otherPinned, general] = await Promise.all([
    courseFixture({ ...home, title: "Gadget" }),
    courseFixture({ ...home, isPinned: true, title: "Gadget 2" }),
    courseFixture({ ...home, isPinned: true, title: "Gadget 1" }),
    courseFixture({ organizationId: brand.id, title: "Everyday tech" }),
  ]);

  const toIdentityCourse = ({ id, title }: Course) => ({
    contentOwner: { organizationId: brand.id, teamOnly: false },
    id,
    title,
  });

  return {
    general: toIdentityCourse(general),
    main: toIdentityCourse(main),
    otherPinned: toIdentityCourse(otherPinned),
    pinned: toIdentityCourse(pinned),
  };
}

function chapterRequest({ course, word }: { course: IdentityCourse; word: string }) {
  return {
    course,
    description: "Keep the device charged",
    kind: "chapter" as const,
    language: "en",
    level: "beginner" as const,
    objectives: [],
    targetLanguage: null,
    title: `Charging ${word}`,
  };
}

/** Placed in its course, since a company's content outside its courses isn't in use. */
async function homedChapter({ course, word }: { course: IdentityCourse; word: string }) {
  const chapter = await libraryChapterFixture({
    homeCourseId: course.id,
    organizationId: course.contentOwner.organizationId,
    title: `Charging ${word}`,
  });

  await courseChapterFixture({ chapterId: chapter.id, courseId: course.id });
  return chapter;
}

async function chapterCandidates(request: ReturnType<typeof chapterRequest>, matchId: string) {
  mockSearchTerms([request.title]);
  const decision = mockDecision(matchId);
  await resolveLibraryIdentity({ request });
  return getCandidateIds(decision);
}

describe("chapter identity of pinned courses", () => {
  it("never offers a pinned course's chapter to another course", async () => {
    const word = uniqueWord();
    const { general, main, pinned } = await productCourses();

    const [fromMain, fromPinned] = await Promise.all([
      homedChapter({ course: main, word }),
      homedChapter({ course: pinned, word }),
    ]);

    const candidates = await chapterCandidates(
      chapterRequest({ course: general, word }),
      fromMain.id,
    );

    expect(candidates).toStrictEqual([fromMain.id]);
    expect(candidates).not.toContain(fromPinned.id);
  });

  it("offers a pinned course no chapter to reuse", async () => {
    const word = uniqueWord();
    const { general, pinned } = await productCourses();
    const generalChapter = await homedChapter({ course: general, word });

    const candidates = await chapterCandidates(
      chapterRequest({ course: pinned, word }),
      generalChapter.id,
    );

    expect(candidates).toStrictEqual([]);
  });
});

async function lessonRequest({ course, word }: { course: IdentityCourse; word: string }) {
  const skill = await skillFixture();

  return {
    course,
    description: "Charge the battery without wearing it out",
    kind: "lesson" as const,
    language: "en",
    level: "beginner" as const,
    skills: [{ id: skill.id, name: skill.name }],
    targetLanguage: null,
    title: `Battery care ${word}`,
  };
}

async function homedLesson({ course, word }: { course: IdentityCourse; word: string }) {
  const chapter = await homedChapter({ course, word });

  const lesson = await libraryLessonFixture({
    homeChapterId: chapter.id,
    organizationId: course.contentOwner.organizationId,
    title: `Battery care ${word}`,
  });

  await chapterLessonFixture({ chapterId: chapter.id, lessonId: lesson.id });
  return lesson;
}

async function lessonCandidates(request: Awaited<ReturnType<typeof lessonRequest>>) {
  mockSearchTerms([request.title]);
  const decision = mockDecision(null);
  await resolveLibraryIdentity({ request });
  return getCandidateIds(decision).toSorted();
}

describe("lesson identity of pinned courses", () => {
  it("offers another course no lesson homed in a pinned course", async () => {
    const word = uniqueWord();
    const { general, main, pinned } = await productCourses();

    const [fromMain, fromGeneral] = await Promise.all([
      homedLesson({ course: main, word }),
      homedLesson({ course: general, word }),
      homedLesson({ course: pinned, word }),
    ]);

    const candidates = await lessonCandidates(await lessonRequest({ course: main, word }));

    expect(candidates).toStrictEqual([fromMain.id, fromGeneral.id].toSorted());
  });

  it("offers a pinned course its own and its company's other lessons, never its product's other courses'", async () => {
    const word = uniqueWord();
    const { general, main, otherPinned, pinned } = await productCourses();

    const [own, fromGeneral] = await Promise.all([
      homedLesson({ course: pinned, word }),
      homedLesson({ course: general, word }),
      homedLesson({ course: main, word }),
      homedLesson({ course: otherPinned, word }),
    ]);

    const candidates = await lessonCandidates(await lessonRequest({ course: pinned, word }));

    expect(candidates).toStrictEqual([own.id, fromGeneral.id].toSorted());
  });
});
