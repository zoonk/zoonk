import "server-only";
import { prisma } from "@zoonk/db";
import { cacheLife, cacheTag } from "next/cache";
import {
  getCourseCacheTag,
  getCourseCurriculumCacheTag,
  getExamBlueprintCacheTag,
} from "../../cache/tags";
import { getChapterAreaFromEvidence } from "../../goals/_utils/chapter-area-evidence";
import { loadCourseExam } from "../../goals/_utils/course-exam";
import { loadCourseOutline } from "../../goals/_utils/course-outline";
import { readLearnerExamStructure } from "../../library/exams/words/learner-exam";
import { joinOptionSkills } from "../../plans/path/option-skills";
import { getCourseEstimateAreas } from "./course-estimate-areas";

export async function readExamChapterAreas(courseId: string) {
  "use cache";
  cacheLife("catalog");
  cacheTag(getCourseCacheTag(courseId), getCourseCurriculumCacheTag(courseId));

  const course = await prisma.orm.public.Course.where({
    format: "exam",
    id: courseId,
    isPublished: true,
    visibility: "public",
  })
    .select("title")
    .first();

  if (!course) {
    return null;
  }

  const [chapters, exam] = await Promise.all([
    loadCourseOutline({ courseId, userId: null }),
    loadCourseExam(courseId),
  ]);

  if (exam) {
    cacheTag(getExamBlueprintCacheTag(exam.blueprint.id));
  }

  const graph = exam ? joinOptionSkills(exam.graph) : { skills: [] };
  const skillAreas = new Map(graph.skills.map((skill) => [skill.skillId, skill.area]));

  const labels = getCourseEstimateAreas({
    chapters,
    graph,
    structure: readLearnerExamStructure(exam?.blueprint),
  });

  const chapterAreas = chapters.flatMap((chapter) => {
    const area = getChapterAreaFromEvidence({ chapter, skillAreas });
    const label = area && (labels.get(area) ?? area);

    return label && label !== course.title ? [[chapter.chapterId, label] as const] : [];
  });

  return chapterAreas.length > 0 && chapterAreas.length === chapters.length
    ? new Map(chapterAreas)
    : null;
}
