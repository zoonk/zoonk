import { collectCourseContentTags } from "@zoonk/core/cache/revalidate-course-content";
import {
  planLessonSkills,
  planScopeLessons,
  storeScopeLessons,
} from "@zoonk/core/library/curriculum/resolve-lesson-skills";
import { resolveIdentities } from "./library-identity";

type Lessons = Parameters<typeof planLessonSkills>[0];

async function planLessonSkillsStep(input: Lessons) {
  "use step";
  return planLessonSkills(input);
}

async function planLessonsStep(input: Parameters<typeof planScopeLessons>[0]) {
  "use step";
  return collectCourseContentTags(() => planScopeLessons(input));
}

async function storeLessonsStep(input: Parameters<typeof storeScopeLessons>[0]) {
  "use step";
  return collectCourseContentTags(() => storeScopeLessons(input));
}

export async function saveLibraryLessons(input: Lessons) {
  const skills = await planLessonSkillsStep(input);

  const { tags, value: plan } = await planLessonsStep({
    input,
    plan: skills,
    resolutions: await resolveIdentities(skills.batch),
  });

  const saved = await storeLessonsStep({ plan, resolutions: await resolveIdentities(plan.batch) });
  return { tags: [...tags, ...saved.tags], value: saved.value };
}
