import "server-only";
import {
  type ContentAudience,
  type CourseLevel,
  and,
  likePattern,
  prisma,
  related,
} from "@zoonk/db";
import { normalizeString } from "@zoonk/utils/string";
import { type LibraryProvenance, toProvenanceData } from "../_utils/library-rows";
import { type GoalSkillRef } from "../curriculum/curriculum-scope";
import {
  type OutlineChapter,
  type OutlineKeys,
  type SavedOutlineChapter,
  saveOutlineChapter,
} from "../curriculum/save-outline-chapter";
import { toNameKey } from "./product-keys";
import { type WhatsNew } from "./release-comparison";
import { whatsNewKey } from "./whats-new-key";

function toWhatsNewKeys({
  audience,
  releaseId,
}: {
  audience: ContentAudience | null;
  releaseId: string;
}): OutlineKeys {
  const prefix = whatsNewKey({ audience, releaseId });

  return { chapter: prefix, skill: (name) => `${prefix}:${toNameKey(name)}` };
}

function toSkillKeys({
  whatsNew,
  ...edition
}: Parameters<typeof toWhatsNewKeys>[0] & { whatsNew: WhatsNew }) {
  const keys = toWhatsNewKeys(edition);
  return whatsNew.skills.map((skill) => ({ ...skill, identityKey: keys.skill(skill.name) }));
}

async function findWhatsNewSkills({
  audience,
  language,
  releaseId,
  whatsNew,
}: {
  audience: ContentAudience | null;
  language: string;
  releaseId: string;
  whatsNew: WhatsNew;
}): Promise<GoalSkillRef[]> {
  const keys = [
    ...new Set(toSkillKeys({ audience, releaseId, whatsNew }).map((skill) => skill.identityKey)),
  ];

  const skills = await prisma.orm.public.Skill.where((row) =>
    and(row.audience.eq(audience), row.identityKey.in(keys), row.language.eq(language)),
  )
    .select("description", "id", "identityKey", "name")
    .all();

  return keys.flatMap((key) => {
    const skill = skills.find((row) => row.identityKey === key);

    return skill
      ? [{ description: skill.description, id: skill.id, key: skill.id, name: skill.name }]
      : [];
  });
}

export async function saveWhatsNewSkills({
  courseId,
  provenance,
  releaseId,
  whatsNew,
}: {
  courseId: string;
  provenance: LibraryProvenance;
  releaseId: string;
  whatsNew: WhatsNew;
}): Promise<GoalSkillRef[]> {
  const { audience, language } = await prisma.orm.public.Course.where({ id: courseId })
    .select("audience", "language")
    .firstOrThrow();

  await prisma.orm.public.Skill.createAndCount(
    toSkillKeys({ audience, releaseId, whatsNew }).map((skill) => ({
      ...toProvenanceData(provenance),
      audience,
      description: skill.description,
      identityKey: skill.identityKey,
      language,
      level: whatsNew.level,
      name: skill.name,
      normalizedName: normalizeString(skill.name),
    })),
    { onConflict: "skip" },
  );

  return findWhatsNewSkills({ audience, language, releaseId, whatsNew });
}

/** Internal workflow bridge: what the "What's new" chapter's outline needs from its course. */
export async function loadWhatsNewOutline(courseId: string) {
  const course = await prisma.orm.public.Course.where({ id: courseId })
    .select("audience", "country", "language", "title")
    .include("courseChapters", (placements) =>
      placements.select("chapterId").include("chapter", (chapter) => chapter.select("title")),
    )
    .firstOrThrow();

  return {
    audience: course.audience,
    chapterTitles: course.courseChapters.map(({ chapter }) => related(chapter).title),
    country: course.country,
    courseTitle: course.title,
    language: course.language,
  };
}

/**
 * Internal workflow bridge: whether an earlier run that failed before the move already saved the
 * release's What's new chapter, so a new run doesn't write a second one.
 */
export async function findWhatsNewChapter({
  courseId,
  releaseId,
}: {
  courseId: string;
  releaseId: string;
}): Promise<boolean> {
  const course = await prisma.orm.public.Course.where({ id: courseId }).select("audience").first();

  if (!course) {
    return false;
  }

  const { chapter: key } = toWhatsNewKeys({ audience: course.audience, releaseId });

  const chapter = await prisma.orm.public.Chapter.where((chapterRow) =>
    and(
      chapterRow.courses.some((courseRow) => courseRow.courseId.eq(courseId)),
      chapterRow.goalSkills.some((goalSkill) =>
        goalSkill.skill.some((skill) => skill.identityKey.like(likePattern.startsWith(`${key}:`))),
      ),
      // A chapter whose lessons failed to save goes through the save again, which claims it anew.
      chapterRow.outlineStatus.eq("completed"),
    ),
  )
    .select("id")
    .first();

  return chapter !== null;
}

/** Internal workflow bridge: the chapter goes last in its band of the product's main course. */
export async function saveWhatsNewChapter({
  chapter,
  courseId,
  level,
  provenance,
  releaseId,
  skills,
  workflowRunId,
}: {
  chapter: OutlineChapter;
  courseId: string;
  level: CourseLevel;
  provenance: LibraryProvenance;
  releaseId: string;
  skills: GoalSkillRef[];
  workflowRunId: string;
}): Promise<SavedOutlineChapter> {
  const [course, last] = await Promise.all([
    prisma.orm.public.Course.where({ id: courseId }).select("audience", "language").firstOrThrow(),
    prisma.orm.public.CourseChapter.where({ courseId, level })
      .orderBy((courseChapter) => courseChapter.position.desc())
      .select("position")
      .first(),
  ]);

  return saveOutlineChapter({
    chapter,
    courseId,
    goalSkills: skills,
    keys: toWhatsNewKeys({ audience: course.audience, releaseId }),
    level,
    position: (last?.position ?? -1) + 1,
    provenance,
    scope: {
      audience: course.audience,
      generalGoal: null,
      language: course.language,
      ownerId: null,
      targetLanguage: null,
      teamId: null,
    },
    workflowRunId,
  });
}
