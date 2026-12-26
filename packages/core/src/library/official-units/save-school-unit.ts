import "server-only";
import { createHash } from "node:crypto";
import { type Course, db, eq, foundRow, sameAs, tables } from "@zoonk/db";
import { lockCourseHome } from "@zoonk/db/course-home";
import { buildLessonIdentityKey } from "@zoonk/utils/identity-key";
import { AI_ORG_SLUG } from "@zoonk/utils/org";
import { normalizeString } from "@zoonk/utils/string";
import { getAvailableCourseSlug } from "../_utils/available-course-slug";
import { type LibraryProvenance, toProvenanceData } from "../_utils/library-rows";
import { attachChapterToCourse } from "../chapters/attach-course-chapter";
import { createLibraryChapter } from "../chapters/create-library-chapter";
import { getContentCountryScope } from "../content-country";
import { planScopeSkills, storeScopeSkills } from "../curriculum/resolve-lesson-skills";
import { type LibraryIdentityResolution } from "../identity/resolve-library-identity";
import { createHomeChapterLessons } from "../lessons/create-library-lesson";
import { placeChapterLessons } from "../lessons/place-chapter-lessons";
import { type CoursePlace } from "./place-course";
import {
  type PlannedUnit,
  type SchoolUnitInput,
  type UnitLesson,
  type UnitSkills,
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
 * The course of one curriculum's subject and grade, whose place is its identity: two states may name a grade
 * alike and ask other things of it. It stays unpublished, so schools reach its lessons through the curriculum
 * and nobody browses it.
 */
async function ensureCourse({
  input,
  place: { curriculumId, gradeKey, subjectKey },
  unit,
}: {
  input: SchoolUnitInput;
  place: CoursePlace;
  unit: PlannedUnit;
}): Promise<Course> {
  const { category, country, language, stage } = input;
  const title = getCourseTitle(input);

  const organization = foundRow(
    await db.query.organizations.findFirst({ where: { slug: AI_ORG_SLUG } }),
  );

  const identity = {
    curriculumId,
    gradeKey,
    language,
    organizationId: organization.id,
    stage,
    subjectKey,
  };

  return db.transaction(async (tx) => {
    await lockCourseHome({ homeId: organization.id, transaction: tx });

    const existing = await tx.query.courses.findFirst({
      where: { ...identity, stage: sameAs(stage) },
    });

    if (existing) {
      return existing;
    }

    const course = await tx
      .insert(tables.courses)
      .values({
        ...identity,
        ...toProvenanceData(toProvenance(unit)),
        country: getContentCountryScope({ country, language }),
        isPublished: false,
        normalizedTitle: normalizeString(title),
        slug: await getAvailableCourseSlug(tx, {
          home: { organizationId: organization.id },
          language,
          title,
        }),
        title,
        visibility: "public",
      })
      .returning()
      .then(foundRow);

    await tx.insert(tables.courseCategories).values({ category, courseId: course.id });
    return course;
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

/** Internal workflow bridge. A class is found by its skills even when nobody has written its lessons. */
export async function saveUnitSkills({
  resolutions,
  skills,
  unit,
}: {
  resolutions: LibraryIdentityResolution[];
  skills: ReturnType<typeof planUnitSkills>;
  unit: PlannedUnit;
}): Promise<UnitSkills> {
  const rows = await storeScopeSkills({ plan: skills, resolutions });
  const ids = skills.skills.map(({ name }, index) => ({ id: rows[index]?.id ?? "", name }));

  return {
    itemSkills: unit.items.map(({ code, skills: asked }) => ({
      code,
      skillIds: pickSkillIds({ asked, ids }),
    })),
    skillIds: ids,
  };
}

function pickSkillIds({
  asked,
  ids,
}: {
  asked: readonly string[];
  ids: UnitSkills["skillIds"];
}): string[] {
  return asked.flatMap((name) => ids.find((skill) => skill.name === name)?.id || []);
}

/**
 * Internal workflow bridge. The unit's lessons are always its own: one written for something else
 * could match by its skills and still leave out what the official text asks.
 */
export async function saveSchoolUnit({
  input,
  place,
  skills,
  unit,
}: {
  input: SchoolUnitInput;
  place: CoursePlace;
  skills: UnitSkills;
  unit: PlannedUnit;
}): Promise<{ courseId: string; lessons: UnitLesson[] }> {
  const course = await ensureCourse({ input, place, unit });
  const provenance = toProvenance(unit);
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
    position: await db.$count(tables.courseChapters, eq(tables.courseChapters.courseId, course.id)),
  });

  const toSkillIds = (asked: readonly string[]) => pickSkillIds({ asked, ids: skills.skillIds });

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

  return { courseId: course.id, lessons };
}
