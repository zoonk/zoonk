import "server-only";
import {
  type Goal,
  type IdList,
  type IdValue,
  type TransactionClient,
  and,
  likePattern,
  not,
  param,
  preparedRead,
  prisma,
  related,
} from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { loadCourseOutline } from "../../goals/_utils/course-outline";
import { type CourseOutlineChapter } from "../../goals/_utils/course-plan-graph";
import { readCourseStart } from "../../goals/course-start-details";
import { libraryRowsVisibleTo } from "../../library/_utils/library-visibility";
import { needsTool } from "../../library/chapters/chapter-tools";
import {
  type CourseOrderedLesson,
  compareCourseOrder,
  getCourseOrder,
  loadChapterTaughtLessons,
  mergePlannerLessons,
} from "../../library/curriculum/chapter-taught-lessons";
import { type LearnerExamBlueprint } from "../../library/exams/words/learner-exam";
import { readQuestionBank } from "../../library/items/load-question-bank";
import {
  LIBRARY_BANK,
  type QuestionBank,
  getBankLessonFilter,
  isLibraryBank,
} from "../../library/items/question-bank";
import { QUICK_LESSON_KEY_WHERE } from "../../library/quick-lessons/quick-lesson-identity";
import { SECOND_TAKE_KEY_WHERE } from "../../library/second-takes/second-take-identity";
import { type PlanGraph } from "../path/plan-state";
import { type PlannerLesson } from "../path/plan-units";
import { withCourseLessonOrder } from "./course-lesson-order";
import { loadCourseSkills } from "./course-skills";
import { goalUsesTools } from "./goal-uses-tools";
import { resolveMixedLessons } from "./mixed-chapter";
import { type SkillCourses, getSkillCourses, pickSkillPlaces } from "./skill-courses";

type TaughtBy = { db: TransactionClient; skillIds: IdList; viewerId: IdValue | null };

function lessonsTeaching({ bank, db, skillIds, viewerId }: TaughtBy & { bank: QuestionBank }) {
  const visible = libraryRowsVisibleTo(viewerId);

  return db.orm.public.LessonSkill.where(getBankLessonFilter(bank))
    .where((tag, tools) =>
      and(
        tag.skillId.in(skillIds),
        tag.lesson.some((lesson) =>
          and(
            visible(lesson),
            not(QUICK_LESSON_KEY_WHERE(lesson, tools)),
            not(SECOND_TAKE_KEY_WHERE(lesson, tools)),
            not(lesson.identityKey.like(likePattern.contains("plan-deepening:"))),
            lesson.setAsideAt.isNull(),
          ),
        ),
      ),
    )
    .select("skillId")
    .include("lesson", (lessons) =>
      lessons
        .select("createdAt", "estimatedMinutes", "homeChapterId", "id", "title")
        .include("chapters", (entries) =>
          entries
            .where((entry) => entry.chapter.some(visible))
            .select("chapterId", "position")
            .include("chapter", (chapters) =>
              chapters
                .select("tools")
                .include("courses", (placements) =>
                  placements
                    .orderBy((placement) => placement.createdAt.asc())
                    .select("courseId", "level", "position"),
                ),
            ),
        ),
    );
}

/** Zoonk's own lessons, which almost every goal is planned from. */
const readLibraryLessons = preparedRead({ skillIds: param.uuids, viewerId: param.uuid }, (values) =>
  lessonsTeaching({ ...values, bank: LIBRARY_BANK, db: prisma }).prepared.all(),
);

async function loadLessons({
  bank,
  db,
  skillCourses,
  skillIds,
  userId,
  withToolChapters,
}: {
  bank: QuestionBank;
  db: TransactionClient;
  skillCourses: SkillCourses;
  skillIds: string[];
  userId: string | null;
  withToolChapters: boolean;
}): Promise<CourseOrderedLesson[]> {
  const rows = await (isLibraryBank(bank) && userId
    ? readLibraryLessons({ skillIds, viewerId: userId }, db)
    : lessonsTeaching({ bank, db, skillIds, viewerId: userId }).all());

  const taught = rows.flatMap((row) => {
    const lesson = related(row.lesson);
    const listed = lesson.chapters.map((entry) => ({ ...entry, chapter: related(entry.chapter) }));

    const places = withToolChapters
      ? listed
      : listed.filter((entry) => !needsTool(entry.chapter.tools));

    if (places.length === 0 && listed.length > 0) {
      return [];
    }

    const chapters = pickSkillPlaces({
      getCourseIds: (entry) => entry.chapter.courses.map((placement) => placement.courseId),
      places,
      skillCourses,
      skillId: row.skillId,
    });

    return chapters ? [{ chapters, lesson, skillId: row.skillId }] : [];
  });

  const lessons = new Map(taught.map((row) => [row.lesson.id, row]));
  const byLesson = Map.groupBy(taught, (row) => row.lesson.id);

  return [...lessons.values()]
    .map(({ chapters, lesson, skillId }) => {
      const chapter =
        chapters.find((entry) => entry.chapterId === lesson.homeChapterId) ?? chapters[0];

      const courses = skillCourses.get(skillId);

      const placement =
        chapter?.chapter.courses.find((entry) => !courses || courses.includes(entry.courseId)) ??
        chapter?.chapter.courses[0];

      return {
        band: placement?.level ?? null,
        chapterId: chapter?.chapterId ?? lesson.homeChapterId,
        createdAt: lesson.createdAt,
        lessonId: lesson.id,
        minutes: lesson.estimatedMinutes,
        order: getCourseOrder({ lessonPosition: chapter?.position ?? 0, placement }),
        skillIds: (byLesson.get(lesson.id) ?? []).map((row) => row.skillId),
        title: lesson.title,
      };
    })
    .toSorted(
      (a, b) =>
        compareCourseOrder(a.order, b.order) ||
        a.createdAt.getTime() - b.createdAt.getTime() ||
        a.lessonId.localeCompare(b.lessonId),
    )
    .map(({ createdAt: _createdAt, ...lesson }) => lesson);
}

export async function loadSkillLessons({
  bank,
  blueprint,
  db = prisma,
  goal,
  skillCourses = new Map(),
  skillIds,
  userId,
}: {
  bank: QuestionBank;
  blueprint?: LearnerExamBlueprint | null;
  db?: TransactionClient;
  goal: Pick<Goal, "examBlueprintId" | "kind" | "language">;
  skillCourses?: SkillCourses;
  skillIds: string[];
  userId: string | null;
}): Promise<PlannerLesson[]> {
  const withToolChapters = await goalUsesTools(goal, blueprint, db);

  const [taught, chapterTaught] = await Promise.all([
    loadLessons({ bank, db, skillCourses, skillIds, userId, withToolChapters }),
    loadChapterTaughtLessons({ bank, db, skillCourses, skillIds, userId, withToolChapters }),
  ]);

  return mergePlannerLessons({ chapterTaught, taught });
}

async function withGoalCourse({
  db,
  primaryCourseId,
  skillCourses,
  skillIds,
  userId,
}: {
  db: TransactionClient;
  primaryCourseId: string | null;
  skillCourses: SkillCourses;
  skillIds: string[];
  userId: string | null;
}): Promise<SkillCourses> {
  const unlisted = skillIds.filter((skillId) => !skillCourses.has(skillId));

  if (!primaryCourseId || unlisted.length === 0) {
    return skillCourses;
  }

  const taught = await loadCourseSkills(
    { courseId: primaryCourseId, skillIds: unlisted, viewerId: userId },
    db,
  );

  return new Map([
    ...skillCourses,
    ...taught.map((skillId) => [skillId, [primaryCourseId]] as const),
  ]);
}

export async function loadGoalPlannerLessons({
  blueprint,
  courseChapters,
  db = prisma,
  goal,
  graph,
  userId,
}: {
  blueprint?: LearnerExamBlueprint | null;
  courseChapters?: readonly CourseOutlineChapter[];
  db?: TransactionClient;
  goal: Pick<Goal, "examBlueprintId" | "kind" | "language" | "primaryCourseId"> &
    Partial<Pick<Goal, "details">>;
  graph: PlanGraph;
  userId: string | null;
}): Promise<PlannerLesson[]> {
  const skillIds = graph.skills.map((skill) => skill.skillId);

  const skillCourses = await withGoalCourse({
    db,
    primaryCourseId: goal.primaryCourseId,
    skillCourses: getSkillCourses(graph),
    skillIds,
    userId,
  });

  const bank = await readQuestionBank({
    graph,
    primaryCourseId: goal.primaryCourseId,
    tx: db,
    viewerId: userId,
  });

  const linked = await loadSkillLessons({
    bank,
    blueprint,
    db,
    goal,
    skillCourses,
    skillIds,
    userId,
  });

  const lessons =
    goal.kind === "exam"
      ? await resolveMixedLessons({ db, graph, lessons: linked, skillCourses, userId })
      : linked;

  const start = readCourseStart(isJsonObject(goal.details) ? goal.details : {});

  const source = graph.courseOutline;

  const originalSkills = graph.skills.filter((skill) =>
    skill.courseIds?.includes(goal.primaryCourseId ?? ""),
  );

  const outlinedPrimaryCourse =
    originalSkills.length > 0 && originalSkills.every((skill) => skill.outlined);

  if (!source && ((!start && !courseChapters) || !outlinedPrimaryCourse)) {
    return lessons;
  }

  const sourceCourseId = source?.courseId ?? goal.primaryCourseId;

  const chapters =
    courseChapters ??
    (sourceCourseId ? await loadCourseOutline({ courseId: sourceCourseId, userId }, db) : []);

  return withCourseLessonOrder({
    chapters,
    endChapterId: source?.endChapterId,
    lessons,
    levels: source?.levels,
    startChapterId: source?.startChapterId ?? start?.chapterId ?? null,
  });
}
