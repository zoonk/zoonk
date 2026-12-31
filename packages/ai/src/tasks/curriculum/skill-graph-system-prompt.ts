import { isOccasionPurpose } from "@zoonk/utils/goal-purpose";
import { fillPromptLanguages, getPromptVarietyName } from "../_utils/prompt-language";
import { selectPromptVariants } from "../_utils/prompt-variants";
import {
  type BoundedPathParams,
  buildsBoundedPath,
  getGraphCourseLevel,
} from "./_utils/bounded-path";
import { COURSE_LEVELS } from "./_utils/course-levels";
import { listsBlueprintTopics, writesExamExtras } from "./_utils/skill-graph-extras";
import { hasWrittenOptions } from "./exam-outline";
import { withLanguageCourseRules } from "./language-course-rules";
import { type SkillGraphParams } from "./skill-graph-calls";
import template from "./skill-graph.prompt.md";

type SubjectStartParams = BoundedPathParams & Pick<SkillGraphParams, "ownLevel">;

export function startsWithSubject(params: SubjectStartParams): boolean {
  const { goalKind, hasMaterial, ownLevel, purpose } = params;

  return (
    goalKind === "learn" &&
    purpose === "deep" &&
    (ownLevel === "none" || ownLevel === "basic") &&
    !hasMaterial &&
    !buildsBoundedPath(params)
  );
}

/** Every call of one exam's graph reads the same text, so they share a cached prefix. */
export function buildSkillGraphSystemPrompt({
  breadth,
  country,
  courseLevel,
  examBlueprint,
  firstSkill,
  goalKind,
  hasMaterial = false,
  language,
  lessonBudget,
  libraryCourses = [],
  librarySkills = false,
  ownLevel,
  planCourses = [],
  practitioner = false,
  product,
  purpose,
  targetLanguage,
}: Pick<
  SkillGraphParams,
  | "breadth"
  | "country"
  | "courseLevel"
  | "examBlueprint"
  | "firstSkill"
  | "goalKind"
  | "hasMaterial"
  | "language"
  | "lessonBudget"
  | "libraryCourses"
  | "librarySkills"
  | "ownLevel"
  | "planCourses"
  | "practitioner"
  | "product"
  | "purpose"
  | "targetLanguage"
>): string {
  const shape = { breadth, courseLevel, goalKind, hasMaterial, product, purpose };
  const variety = getPromptVarietyName({ language, region: country });
  const bounded = buildsBoundedPath(shape);

  const rules = withLanguageCourseRules({
    levels: goalKind === "language" ? COURSE_LEVELS : [],
    template,
    writes: "graph",
  });

  const variants = selectPromptVariants({
    template: rules.template,
    variants: {
      ...rules.variants,
      bounded,
      budget: Boolean(lessonBudget),
      careerChange: goalKind === "learn" && purpose === "careerChange",
      courseLevel: Boolean(getGraphCourseLevel(shape)),
      domainShares: Boolean(examBlueprint?.subjects.some((subject) => subject.topicGroups?.length)),
      exam: goalKind === "exam",
      extras: writesExamExtras({ goalKind, hasMaterial, lessonBudget }),
      field: !bounded,
      firstSkill: goalKind === "learn" && Boolean(firstSkill),
      language: goalKind === "language",
      learn: goalKind === "learn",
      libraryCourses: goalKind === "exam" && libraryCourses.length > 0,
      librarySkills: goalKind === "exam" && librarySkills,
      material: hasMaterial,
      occasion: bounded && isOccasionPurpose(purpose),
      planCourses: goalKind === "learn" && planCourses.length > 0,
      practitioner,
      product: Boolean(product),
      subjectStart: startsWithSubject({ ...shape, ownLevel }),
      topics: listsBlueprintTopics({ examBlueprint, goalKind }),
      variety: Boolean(variety),
      writtenOptions: hasWrittenOptions(examBlueprint),
    },
  });

  return fillPromptLanguages({ learnerLanguage: language, targetLanguage, template: variants })
    .replaceAll("{{TARGET_LANGUAGE}}", "the language GOAL names")
    .replaceAll("{{VARIETY}}", () => variety ?? "");
}
