import "server-only";
import {
  type Filter,
  type Goal,
  type TransactionClient,
  asc,
  db,
  matching,
  tables,
} from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { loadCourseOutline } from "../../goals/_utils/course-outline";
import { readCourseStart } from "../../goals/course-start-details";
import { libraryRowsVisibleTo } from "../../library/_utils/library-visibility";
import { needsTool } from "../../library/chapters/chapter-tools";
import {
  type CourseOrderedLesson,
  compareCourseOrder,
  getCourseOrder,
  loadChapterTaughtLessons,
  loadRestOfSituations,
  mergePlannerLessons,
} from "../../library/curriculum/chapter-taught-lessons";
import { type LearnerExamBlueprint } from "../../library/exams/words/learner-exam";
import { readQuestionBank } from "../../library/items/load-question-bank";
import { type QuestionBank, getBankLessonFilter } from "../../library/items/question-bank";
import { isSceneLesson } from "../../library/language/scene-lesson-identity";
import { QUICK_LESSON_KEY_WHERE } from "../../library/quick-lessons/quick-lesson-identity";
import { SECOND_TAKE_KEY_WHERE } from "../../library/second-takes/second-take-identity";
import { type PlanGraph } from "../path/plan-state";
import { type PlannerLesson } from "../path/plan-units";
import { withCourseLessonOrder } from "./course-lesson-order";
import { goalUsesTools } from "./goal-uses-tools";
import { resolveMixedLessons } from "./mixed-chapter";
import { type SkillCourses, getSkillCourses, pickSkillPlaces } from "./skill-courses";

async function loadLessons({
  bank,
  db: client,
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
  const rows = await client.query.lessonSkills.findMany({
    columns: { skillId: true },
    orderBy: (row) => [asc(row.createdAt), asc(row.skillId)],
    where: {
      AND: [getBankLessonFilter(bank)],
      lesson: {
        ...libraryRowsVisibleTo(userId),
        NOT: {
          OR: [
            QUICK_LESSON_KEY_WHERE,
            SECOND_TAKE_KEY_WHERE,
            { identityKey: { like: "%plan-deepening:%" } },
          ],
        },
        setAsideAt: { isNull: true },
      },
      skillId: { in: [...skillIds] },
    },
    with: {
      lesson: {
        columns: {
          createdAt: true,
          estimatedMinutes: true,
          homeChapterId: true,
          id: true,
          identityKey: true,
          title: true,
        },
        with: {
          chapters: {
            columns: { chapterId: true, position: true },
            orderBy: (row) => [asc(row.createdAt), asc(row.chapterId)],
            where: { chapter: libraryRowsVisibleTo(userId) },
            with: {
              chapter: {
                columns: { tools: true },
                with: {
                  courses: {
                    columns: { courseId: true, level: true, position: true },
                    orderBy: (row) => [asc(row.createdAt), asc(row.courseId)],
                  },
                },
              },
            },
          },
        },
      },
    },
  });

  const taught = rows.flatMap((row) => {
    const places = withToolChapters
      ? row.lesson.chapters
      : row.lesson.chapters.filter((entry) => !needsTool(entry.chapter.tools));

    if (places.length === 0 && row.lesson.chapters.length > 0) {
      return [];
    }

    const chapters = pickSkillPlaces({
      getCourseIds: (entry) => entry.chapter.courses.map((placement) => placement.courseId),
      places,
      skillCourses,
      skillId: row.skillId,
    });

    return chapters ? [{ ...row, chapters }] : [];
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
        ...(isSceneLesson(lesson) && { scene: true as const }),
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
  db: client = db,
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
  const withToolChapters = await goalUsesTools(goal, blueprint, client);

  const [taught, chapterTaught] = await Promise.all([
    loadLessons({ bank, db: client, skillCourses, skillIds, userId, withToolChapters }),
    loadChapterTaughtLessons({
      bank,
      db: client,
      skillCourses,
      skillIds,
      userId,
      withToolChapters,
    }),
  ]);

  const rest = await loadRestOfSituations({ chapterTaught, db: client, taught, userId });

  return mergePlannerLessons({ chapterTaught: [...chapterTaught, ...rest], taught });
}

async function withGoalCourse({
  db: client,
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

  const visible = libraryRowsVisibleTo(userId);

  const inCourse = {
    ...visible,
    courses: { courseId: primaryCourseId },
  } satisfies Filter<"chapters">;

  const [byLesson, byChapter] = await Promise.all([
    client
      .selectDistinct({ skillId: tables.lessonSkills.skillId })
      .from(tables.lessonSkills)
      .where(
        matching.lessonSkills({
          lesson: { ...visible, chapters: { chapter: inCourse }, setAsideAt: { isNull: true } },
          skillId: { in: [...unlisted] },
        }),
      ),
    client
      .selectDistinct({ skillId: tables.chapterSkills.skillId })
      .from(tables.chapterSkills)
      .where(matching.chapterSkills({ chapter: inCourse, skillId: { in: [...unlisted] } })),
  ]);

  const taught = [...new Set([...byLesson, ...byChapter].map((row) => row.skillId))];

  return new Map([
    ...skillCourses,
    ...taught.map((skillId) => [skillId, [primaryCourseId]] as const),
  ]);
}

export async function loadGoalPlannerLessons({
  blueprint,
  db: client = db,
  goal,
  graph,
  userId,
}: {
  blueprint?: LearnerExamBlueprint | null;
  db?: TransactionClient;
  goal: Pick<Goal, "examBlueprintId" | "kind" | "language" | "primaryCourseId"> &
    Partial<Pick<Goal, "details">>;
  graph: PlanGraph;
  userId: string | null;
}): Promise<PlannerLesson[]> {
  const skillIds = graph.skills.map((skill) => skill.skillId);

  const skillCourses = await withGoalCourse({
    db: client,
    primaryCourseId: goal.primaryCourseId,
    skillCourses: getSkillCourses(graph),
    skillIds,
    userId,
  });

  const bank = await readQuestionBank({
    graph,
    primaryCourseId: goal.primaryCourseId,
    tx: client,
    viewerId: userId,
  });

  const linked = await loadSkillLessons({
    bank,
    blueprint,
    db: client,
    goal,
    skillCourses,
    skillIds,
    userId,
  });

  const lessons =
    goal.kind === "exam"
      ? await resolveMixedLessons({ db: client, graph, lessons: linked, skillCourses, userId })
      : linked;

  const start = readCourseStart(isJsonObject(goal.details) ? goal.details : {});

  const source = graph.courseOutline;

  const originalSkills = graph.skills.filter((skill) =>
    skill.courseIds?.includes(goal.primaryCourseId ?? ""),
  );

  const outlinedPrimaryCourse =
    originalSkills.length > 0 && originalSkills.every((skill) => skill.outlined);

  if (!source && (!start || !outlinedPrimaryCourse)) {
    return lessons;
  }

  const sourceCourseId = source?.courseId ?? goal.primaryCourseId;

  const chapters = sourceCourseId
    ? await loadCourseOutline({ courseId: sourceCourseId, userId }, client)
    : [];

  return withCourseLessonOrder({
    chapters,
    endChapterId: source?.endChapterId,
    lessons,
    levels: source?.levels,
    startChapterId: source?.startChapterId ?? start?.chapterId ?? null,
  });
}
