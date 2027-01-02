import { type CallWait, chooseServiceTier } from "@zoonk/ai/provider-options";
import {
  type CourseOutlineParams,
  type generateCourseOutline,
} from "@zoonk/ai/tasks/curriculum/course-outline";
import { type ContentAnalytics, toContentAnalytics } from "../generation/content-analytics";
import {
  type CourseBandNeed,
  type CourseOutlineNeed,
  type CurriculumScope,
  type GoalSkillRef,
  getScopeModel,
} from "./curriculum-scope";
import { type CourseOutline } from "./save-outline-chapter";
import { selectOutlineChapters } from "./select-outline-chapters";
import { type ExtensionPlan } from "./skill-extensions";

export type OutlineProvenance = Awaited<ReturnType<typeof generateCourseOutline>>["provenance"];

export type BandPlan = {
  audience?: CurriculumScope["audience"];
  country: string | null;
  courseTitle: string;
  level: CourseBandNeed["level"];
  writesWholeBand: boolean;
  material: string | null;
  nextPosition: number;
  otherChapterTitles: string[];
  product: CourseOutlineParams["product"];
  skills: GoalSkillRef[];
  extensions: ExtensionPlan[];
  taughtElsewhere: string[];
  withoutTools: boolean;
};

export function pickChapters({ outline, plan }: { outline: CourseOutline; plan: BandPlan }) {
  return selectOutlineChapters({ chapters: outline.chapters, plan });
}

/**
 * The skills whose laws an outline reads first: a notice names rules by their parts alone, so an
 * exam's skill can be "Seção VIII" with nothing that says what it's about.
 */
export function listLawSkills({
  plan,
  scope,
}: {
  plan: BandPlan;
  scope: CurriculumScope;
}): GoalSkillRef[] {
  const readsLaws =
    Boolean(scope.exams?.length) && !scope.targetLanguage && !plan.material && !plan.product;

  return readsLaws ? [...plan.skills, ...plan.extensions.map(({ skill }) => skill)] : [];
}

/** The band chapter each skill no band chapter teaches gets its chapter after, if the band has one. */
export type BandAnchors = Record<string, string | null>;

/** Learners' plans start on the band's first chapter, so a new chapter goes after it at the earliest. */
export function toBandAnchors({
  answers,
  chapters,
  keys,
}: {
  answers: ReadonlyMap<string, { after: number }>;
  chapters: readonly { chapterId: string }[];
  keys: readonly string[];
}): BandAnchors {
  return Object.fromEntries(
    keys.map((key) => {
      const after = Math.min(Math.max(answers.get(key)?.after ?? 1, 1), chapters.length);
      return [key, chapters[after - 1]?.chapterId ?? null];
    }),
  );
}

export function toChapterPosition({
  early,
  index,
  plan,
}: {
  early: { position: number } | null;
  index: number;
  plan: BandPlan;
}): number {
  const position = plan.nextPosition + index;
  return early && position >= early.position ? position + 1 : position;
}

type ChapterMove = { afterChapterId: string; chapterId: string };

export function toChapterMoves({
  anchors,
  plan,
  written,
}: {
  anchors: BandAnchors;
  plan: BandPlan;
  written: readonly { chapterId: string; kept: boolean; skillKeys: readonly string[] }[];
}): ChapterMove[] {
  return written.flatMap(({ chapterId, kept, skillKeys }) => {
    if (kept) {
      return [];
    }

    const extension = plan.extensions.find((item) => skillKeys.includes(item.skill.key));

    if (extension) {
      return [{ afterChapterId: extension.afterChapterId, chapterId }];
    }

    const afterChapterId = skillKeys.map((item) => anchors[item]).find(Boolean);
    return afterChapterId ? [{ afterChapterId, chapterId }] : [];
  });
}

export type BandInput = Pick<CourseOutlineNeed, "skillAreas"> & {
  analytics?: ContentAnalytics;
  courseId: string;
  /** The stored texts of the laws its skills name. */
  lawSourceIds?: readonly string[];
  plan: BandPlan;
  scope: CurriculumScope;
  workflowRunId: string;
};

function getBandWait({ background, waited }: { background?: boolean; waited: boolean }): CallWait {
  if (waited) {
    return "learner";
  }

  return background ? "later" : "soon";
}

export type BandWait = { background?: boolean; waitedSkillId?: string };

export function getBandTier({
  background,
  plan,
  waitedSkillId,
}: BandWait & Pick<BandInput, "plan">) {
  return chooseServiceTier({
    wait: getBandWait({
      background,
      waited: plan.skills.some((skill) => skill.id === waitedSkillId),
    }),
  });
}

export function toOutlineParams({
  analytics,
  plan,
  scope,
  workflowRunId,
}: Omit<BandInput, "courseId">): CourseOutlineParams {
  const forExam = Boolean(scope.exams?.length);

  return {
    analytics: toContentAnalytics({ analytics, scope, workflowRunId }),
    chaptersBefore: plan.nextPosition,
    country: plan.country,
    courseTitle: plan.courseTitle,
    exams: scope.exams,
    extendSkills: plan.extensions.map(({ chapters, lessons, skill }) => ({
      area: forExam ? skill.area : null,
      chapters: chapters.map((chapter) => ({ lessons: chapter.lessons, title: chapter.title })),
      description: skill.description,
      key: skill.key,
      lessons,
      name: skill.name,
    })),
    language: scope.language,
    level: plan.level,
    material: plan.material ?? undefined,
    model: getScopeModel(scope),
    otherLevelChapters: plan.otherChapterTitles,
    practitioner: plan.audience === "practitioner",
    product: plan.product,
    readerStage: scope.readerStage,
    // A course from the learner's material is sized to what fits before their test.
    requiredSkills: plan.skills.map(({ area, description, key, lessons, name }) => ({
      area: forExam ? area : null,
      description,
      key,
      lessons: plan.material ? lessons : undefined,
      name,
    })),
    targetLanguage: scope.targetLanguage,
    taughtElsewhere: plan.taughtElsewhere,
    withoutTools: plan.withoutTools,
  };
}
