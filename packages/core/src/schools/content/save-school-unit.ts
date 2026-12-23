import "server-only";
import { createHash } from "node:crypto";
import { type Course, prisma } from "@zoonk/db";
import { lockCourseHome } from "@zoonk/db/course-home";
import { buildLessonIdentityKey } from "@zoonk/utils/identity-key";
import { AI_ORG_SLUG } from "@zoonk/utils/org";
import { normalizeString } from "@zoonk/utils/string";
import { getAvailableCourseSlug } from "../../library/_utils/available-course-slug";
import { type LibraryProvenance, toProvenanceData } from "../../library/_utils/library-rows";
import { attachChapterToCourse } from "../../library/chapters/attach-course-chapter";
import { createLibraryChapter } from "../../library/chapters/create-library-chapter";
import { getContentCountryScope } from "../../library/content-country";
import { planScopeSkills, storeScopeSkills } from "../../library/curriculum/resolve-lesson-skills";
import { type LibraryIdentityResolution } from "../../library/identity/resolve-library-identity";
import { createHomeChapterLessons } from "../../library/lessons/create-library-lesson";
import { placeChapterLessons } from "../../library/lessons/place-chapter-lessons";
import {
  type ItemSkills,
  type PlannedUnit,
  type SchoolUnitInput,
  type UnitLesson,
} from "./school-unit-contract";
import { toLessonCurriculum } from "./unit-parts";

/** A grade's stage says who reads; every idea in it is new to them. */
const UNIT_LEVEL = "beginner" as const;
const HASH_LENGTH = 24;

function toProvenance({ model, promptVersion, runId }: PlannedUnit): LibraryProvenance {
  return { generatedAt: new Date(), model, promptVersion, runId };
}

function getCourseTitle({ grade, subject }: SchoolUnitInput): string {
  return `${subject}, ${grade}`;
}

/**
 * The course of one subject and grade. It stays unpublished: schools reach its lessons through the
 * curriculum, and nobody browses it.
 */
async function ensureCourse({
  input,
  unit,
}: {
  input: SchoolUnitInput;
  unit: PlannedUnit;
}): Promise<Course> {
  const { category, country, language, stage } = input;
  const title = getCourseTitle(input);

  const organization = await prisma.organization.findUniqueOrThrow({
    where: { slug: AI_ORG_SLUG },
  });

  const identity = {
    country: getContentCountryScope({ country, language }),
    language,
    normalizedTitle: normalizeString(title),
    organizationId: organization.id,
    stage,
  };

  return prisma.$transaction(async (tx) => {
    await lockCourseHome({ homeId: organization.id, transaction: tx });
    const existing = await tx.course.findFirst({ where: identity });

    if (existing) {
      return existing;
    }

    return tx.course.create({
      data: {
        ...identity,
        ...toProvenanceData(toProvenance(unit)),
        categories: { create: [{ category }] },
        isPublished: false,
        slug: await getAvailableCourseSlug(tx, {
          home: { organizationId: organization.id },
          language,
          title,
        }),
        title,
        visibility: "public",
      },
    });
  });
}

/** The same items make the same unit, so a run that starts over finds what it saved. */
function getUnitKey({ courseId, input }: { courseId: string; input: SchoolUnitInput }): string {
  const codes = input.items.map(({ code, text }) => `${code}:${text}`).toSorted();
  const hash = createHash("sha256").update(JSON.stringify(codes)).digest("hex");

  return `school-unit:${courseId}:${hash.slice(0, HASH_LENGTH)}`;
}

/** Skills are shared by every age and course, so a unit's are matched with the library's. */
export function planUnitSkills({ input, unit }: { input: SchoolUnitInput; unit: PlannedUnit }) {
  return planScopeSkills({
    analytics: input.analytics,
    provenance: toProvenance(unit),
    scope: {
      country: getContentCountryScope(input),
      generalGoal: null,
      language: input.language,
      ownerId: null,
      targetLanguage: null,
      teamId: null,
    },
    skills: unit.items.flatMap(({ parts, skills }) =>
      skills.map((name) => ({
        course: getCourseTitle(input),
        description:
          unit.lessons.find((lesson) => lesson.skills.includes(name))?.canDo ??
          parts.map(({ asks }) => asks).join("; "),
        level: UNIT_LEVEL,
        name,
      })),
    ),
  });
}

/**
 * Internal workflow bridge. The unit's lessons are always its own: one written for something else
 * could match by its skills and still leave out what the official text asks.
 */
export async function saveSchoolUnit({
  input,
  resolutions,
  skills,
  unit,
}: {
  input: SchoolUnitInput;
  resolutions: LibraryIdentityResolution[];
  skills: ReturnType<typeof planUnitSkills>;
  unit: PlannedUnit;
}): Promise<{ courseId: string; itemSkills: ItemSkills[]; lessons: UnitLesson[] }> {
  const course = await ensureCourse({ input, unit });
  const provenance = toProvenance(unit);
  const skillRows = await storeScopeSkills({ plan: skills, resolutions });
  const { language, stage } = input;

  const { chapter } = await createLibraryChapter({
    description: unit.description,
    homeCourseId: course.id,
    identityKey: getUnitKey({ courseId: course.id, input }),
    language,
    level: UNIT_LEVEL,
    objectives: unit.lessons.map(({ canDo }) => canDo),
    ownerId: null,
    provenance,
    targetLanguage: null,
    title: unit.title,
  });

  await attachChapterToCourse({
    chapterId: chapter.id,
    courseId: course.id,
    level: UNIT_LEVEL,
    position: await prisma.courseChapter.count({ where: { courseId: course.id } }),
  });

  const names = skills.skills.map(({ name }) => name);

  const toSkillIds = (asked: readonly string[]) =>
    asked.flatMap((name) => skillRows[names.indexOf(name)]?.id ?? []);

  const created = await createHomeChapterLessons({
    homeChapterId: chapter.id,
    lessons: unit.lessons.map((lesson) => {
      const skillIds = toSkillIds(lesson.skills);

      return {
        canDo: lesson.canDo,
        description: lesson.description,
        estimatedMinutes: lesson.minutes,
        identityKey: buildLessonIdentityKey({
          courseId: course.id,
          level: UNIT_LEVEL,
          skillIds,
          targetLanguage: null,
          title: `${chapter.id} ${lesson.title}`,
        }),
        language,
        level: UNIT_LEVEL,
        provenance,
        skillIds,
        stage,
        targetLanguage: null,
        title: lesson.title,
      };
    }),
    ownerId: null,
  });

  const lessons = created.map(({ lesson }, index) => ({
    curriculum: toLessonCurriculum({ items: input.items, lesson: index, unit }),
    lessonId: lesson.id,
    skillIds: toSkillIds(unit.lessons[index]?.skills ?? []),
    title: lesson.title,
  }));

  await placeChapterLessons({
    chapterId: chapter.id,
    lessonIds: lessons.map(({ lessonId }) => lessonId),
    tools: [],
  });

  return {
    courseId: course.id,
    itemSkills: unit.items.map(({ code, skills: asked }) => ({
      code,
      skillIds: toSkillIds(asked),
    })),
    lessons,
  };
}
