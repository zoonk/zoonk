import { type CourseLevel, type Goal, type PlanItem } from "@zoonk/db";
import { CourseLevel as COURSE_LEVELS } from "@zoonk/db/enums";
import { type PlanScope, isHalfStudied, measureStudied } from "../../plans/_utils/half-studied";
import { getWorkProgress, isWorkFinished } from "../../plans/_utils/work-progress";
import { LEARN_KINDS, isStandIn } from "../../plans/path/plan-item-rules";
import { listCoveredLessons } from "../../plans/path/stages";

const LEVEL_ORDER = Object.values(COURSE_LEVELS);

export const COURSE_GOALS: ReadonlySet<Goal["kind"]> = new Set(["learn", "exam"]);

export type CertifiableItem = Pick<
  PlanItem,
  "completedAt" | "kind" | "lessonId" | "lessons" | "minutes" | "skillId" | "stageId" | "status"
> & {
  /** The chapter a learn item counts in: its own, or its lesson's home chapter. */
  chapterId: string | null;
  id?: string;
  /** That chapter's level in the primary course, or a stand-in's skill level. */
  level: CourseLevel | null;
};

export type LevelChapter = {
  chapterId: string;
  createdAt: Date;
  level: CourseLevel;
  /**
   * The plan's finished lessons taught every skill its lessons teach: a course-start plan teaches
   * a skill once, so it leaves out a chapter whose skills an earlier chapter already teaches.
   */
  taughtInPlan: boolean;
};

export type CertificateUnit = {
  /** The chapters its learn items count in, in plan order. */
  chapterIds: string[];
  courseLevel: CourseLevel | null;
  finished: boolean;
  items: CertifiableItem[];
  key: string;
};

function getCourseLevelKey({ courseId, level }: { courseId: string; level: CourseLevel }) {
  return `${courseId}:${level}`;
}

function isStudied(item: CertifiableItem): boolean {
  return getWorkProgress(item.status) === "studied";
}

/**
 * One set of lessons sizes the unit and credits it: every lesson teaching its skills, each once,
 * whichever unit holds it, with what those skills still lack.
 */
function isHalfOfSkillsStudied({
  learn,
  scope,
  skillIds,
}: {
  learn: readonly CertifiableItem[];
  scope: PlanScope;
  skillIds: ReadonlySet<string>;
}): boolean {
  return isHalfStudied(
    measureStudied({
      items: learn.filter((item) => !isStandIn(item) || skillIds.has(item.skillId ?? "")),
      lessonIds: new Set(
        scope.lessons.flatMap((lesson) =>
          lesson.skillIds.some((skillId) => skillIds.has(skillId)) ? lesson.lessonId : [],
        ),
      ),
      unwritten: scope.unwritten.reduce(
        (sum, skill) => (skillIds.has(skill.skillId) ? sum + skill.lessons : sum),
        0,
      ),
    }),
  );
}

/**
 * Every lesson studied or known, at least half of its skills' lessons studied, and the fights that
 * ask about them won, or left out by a test that found it all known. A skipped lesson and a lost
 * fight aren't done, and lessons no fight asks about have no result to count, except on a
 * path without fights, such as an instrument's, which its lessons alone certify. An exam's
 * mocks and reviews rehearse the exam rather than teach, so they never count.
 */
function isUnitDone({
  asked,
  fights,
  halfStudied,
  hasFights,
  learn,
}: {
  asked: ReadonlySet<CertifiableItem>;
  fights: readonly CertifiableItem[];
  halfStudied: boolean;
  hasFights: boolean;
  learn: readonly CertifiableItem[];
}): boolean {
  return (
    learn.length > 0 &&
    halfStudied &&
    (!hasFights || learn.every((item) => item.stageId === null || asked.has(item))) &&
    [...learn, ...fights].every((item) => isWorkFinished(item.status))
  );
}

function listChapterIds(learn: readonly CertifiableItem[]): string[] {
  return [...new Set(learn.flatMap((item) => item.chapterId ?? []))];
}

/**
 * The level as it stood when the plan began must all be in it: a mid-level start or a plan that
 * took part of a level doesn't certify it, while chapters added after the plan began, or whose
 * skills the plan teaches elsewhere, don't block it. It reads only what core wrote, never the
 * goal's details, which the learner can edit.
 */
function holdsWholeLevel({
  chapterIds,
  level,
  levelChapters,
  planCreatedAt,
}: {
  chapterIds: readonly string[];
  level: CourseLevel;
  levelChapters: readonly LevelChapter[];
  planCreatedAt: Date;
}): boolean {
  const held = new Set(chapterIds);

  return levelChapters
    .filter((chapter) => chapter.level === level && chapter.createdAt <= planCreatedAt)
    .every((chapter) => held.has(chapter.chapterId) || chapter.taughtInPlan);
}

/**
 * A plan earns a certificate per level of its primary course it finishes whole, when that course
 * is a Library path (`levelCourseId`), and one for the plan itself once it's finished with studied
 * lessons no certified level covers: a plan without levels, a partial level, other courses'
 * lessons. A level the learner certified in another goal covers its lessons here too.
 */
export function listCertificateUnits({
  goal,
  hasFights = true,
  heldKeys,
  items,
  levelChapters,
  levelCourseId,
  planCreatedAt,
  scope,
  skillLevels,
}: {
  goal: Pick<Goal, "id" | "kind">;
  /** Whether the path has fights. */
  hasFights?: boolean;
  heldKeys: ReadonlySet<string>;
  /** In path order. */
  items: readonly CertifiableItem[];
  levelChapters: readonly LevelChapter[];
  levelCourseId: string | null;
  planCreatedAt: Date;
  scope: PlanScope;
  /** The levels at which the plan's primary course teaches each graph skill. */
  skillLevels: ReadonlyMap<string, readonly CourseLevel[]>;
}): CertificateUnit[] {
  if (!COURSE_GOALS.has(goal.kind)) {
    return [];
  }

  const learn = items.filter((item) => LEARN_KINDS.has(item.kind));
  const fights = items.filter((item) => item.kind === "boss");
  const covered = listCoveredLessons(items).filter(({ closer }) => closer.kind === "boss");
  const asked = new Set(covered.flatMap(({ lessons }) => lessons));

  const levelUnits = levelCourseId
    ? LEVEL_ORDER.flatMap((level) => {
        const unitLearn = learn.filter((item) => item.level === level);

        if (unitLearn.length === 0) {
          return [];
        }

        const unitFights = covered.flatMap(({ closer, lessons }) =>
          lessons.some((item) => item.level === level) ? [closer] : [],
        );

        const chapterIds = listChapterIds(unitLearn);

        const finished =
          holdsWholeLevel({ chapterIds, level, levelChapters, planCreatedAt }) &&
          isUnitDone({
            asked,
            fights: unitFights,
            halfStudied: isHalfOfSkillsStudied({
              learn,
              scope: { ...scope, lessons: scope.courseLessons },
              skillIds: new Set(
                [...skillLevels].flatMap(([skillId, taught]) =>
                  taught.includes(level) ? skillId : [],
                ),
              ),
            }),
            hasFights,
            learn: unitLearn,
          });

        return [
          {
            chapterIds,
            courseLevel: level,
            finished,
            items: [...unitLearn, ...unitFights],
            key: getCourseLevelKey({ courseId: levelCourseId, level }),
          },
        ];
      })
    : [];

  const certified = new Set(
    levelUnits.flatMap((unit) => (unit.finished || heldKeys.has(unit.key) ? unit.courseLevel : [])),
  );

  const planUnit: CertificateUnit = {
    chapterIds: listChapterIds(learn),
    courseLevel: null,
    finished:
      learn.some((item) => isStudied(item) && (!item.level || !certified.has(item.level))) &&
      isUnitDone({
        asked,
        fights,
        halfStudied: isHalfOfSkillsStudied({
          learn,
          scope,
          skillIds: new Set(scope.keptSkills.map((skill) => skill.skillId)),
        }),
        hasFights,
        learn,
      }),
    items: [...learn, ...fights],
    key: goal.id,
  };

  return [...levelUnits, planUnit];
}
