import "server-only";
import { type CourseLevel, type Goal, asc, db } from "@zoonk/db";
import { getBandRank } from "../../learner/placement/placement-graph";
import { getPlanCourseId } from "../../library/curriculum/goal-plan-graph";
import { isReadingLesson } from "../../library/language/reading/reading-lesson-identity";
import { type PathItem } from "../path/path-item";
import { type PlanState } from "../path/plan-state";

/** `chapterId` is null for a topic no chapter teaches yet, which goes by its own name. */
export type PassedChapter = {
  chapterId: string | null;
  lessons: number;
  /** The first lesson left of a chapter the learner began, which their plan shows as studied. */
  nextTitle: string | null;
  skillIds: string[];
  title: string;
};

type Leveled = PassedChapter & { level: CourseLevel | null };

type PassedSearch = Pick<PlanState, "graph" | "settings"> & {
  goal: Pick<Goal, "primaryCourseId">;
  items: readonly Pick<PathItem, "chapterId" | "lessonId" | "status">[];
};

/** The course's chapters before the learner's start, in course order, whatever each teaches. */
async function loadChaptersBefore({
  courseId,
  startChapterId,
}: {
  courseId: string;
  startChapterId: string;
}) {
  const placements = await db.query.courseChapters.findMany({
    columns: { chapterId: true, level: true },
    orderBy: (row) => [asc(row.level), asc(row.position)],
    where: { courseId, level: { ne: "overview" } },
    with: {
      chapter: {
        columns: { title: true },
        with: {
          goalSkills: { columns: { skillId: true } },
          lessons: {
            columns: {},
            orderBy: (row) => [asc(row.position)],
            with: {
              lesson: {
                columns: { id: true, identityKey: true, setAsideAt: true, title: true },
                with: { skills: { columns: { skillId: true } } },
              },
            },
          },
        },
      },
    },
  });

  const start = placements.findIndex(({ chapterId }) => chapterId === startChapterId);

  return placements.slice(0, Math.max(0, start)).map(({ chapter, chapterId, level }) => {
    const lessons = chapter.lessons.map((entry) => entry.lesson);

    return {
      chapterId,
      lessons: lessons.filter((lesson) => !lesson.setAsideAt && !isReadingLesson(lesson)),
      level,
      skillIds: [...chapter.goalSkills, ...lessons.flatMap((lesson) => lesson.skills)].map(
        (tag) => tag.skillId,
      ),
      title: chapter.title,
    };
  });
}

async function loadTopicLevels(skillIds: string[]) {
  const skills = await db.query.skills.findMany({
    columns: { id: true, level: true },
    where: { id: { in: skillIds } },
  });

  return new Map(skills.map((skill) => [skill.id, skill.level]));
}

async function loadPassed({
  goal,
  graph,
  items,
  settings,
}: PassedSearch): Promise<{ beforeIds: Set<string>; passed: Leveled[] }> {
  const passedTopics = graph.skills.filter((skill) => skill.pastLevel);
  const courseId = getPlanCourseId({ goal, graph });
  const { startChapterId } = settings;

  if (passedTopics.length === 0 && !startChapterId) {
    return { beforeIds: new Set(), passed: [] };
  }

  const [before, levels] = await Promise.all([
    courseId && startChapterId ? loadChaptersBefore({ courseId, startChapterId }) : [],
    loadTopicLevels(passedTopics.map((skill) => skill.skillId)),
  ]);

  const planned = new Set(graph.skills.map((skill) => skill.skillId));
  const status = new Map(items.map((item) => [item.lessonId, item.status]));

  const broughtBack = new Set(
    settings.chapterMoves?.flatMap((move) => (move.to === "out" ? [] : move.chapterId)),
  );

  const chapters = before.flatMap(({ lessons, skillIds, ...chapter }): Leveled[] => {
    const own = [...new Set(skillIds)].filter((id) => planned.has(id));
    const waiting = lessons.filter(({ id }) => (status.get(id) ?? "skipped") === "skipped");

    // One the learner opened before stays in their plan while the rest of its chapter waits.
    const isPassed =
      lessons.some(({ id }) => !status.has(id)) && !broughtBack.has(chapter.chapterId);

    const isBegun = waiting.length < lessons.length;

    return own.length > 0 && isPassed
      ? [
          {
            ...chapter,
            lessons: waiting.length,
            nextTitle: isBegun ? (waiting[0]?.title ?? null) : null,
            skillIds: own,
          },
        ]
      : [];
  });

  const taught = new Set(before.flatMap((chapter) => chapter.skillIds));

  const topics = passedTopics.flatMap(({ lessons, name, skillId }): Leveled[] =>
    taught.has(skillId)
      ? []
      : [
          {
            chapterId: null,
            lessons,
            level: levels.get(skillId) ?? null,
            nextTitle: null,
            skillIds: [skillId],
            title: name,
          },
        ],
  );

  return {
    beforeIds: new Set(before.map((chapter) => chapter.chapterId)),
    passed: [...chapters, ...topics],
  };
}

/**
 * What a language plan passed over before the learner's start and they haven't brought back, in
 * course order: empty for a plan from zero. `beforeIds` are all of the course's chapters there.
 */
export async function loadPassedChapters(
  search: PassedSearch,
): Promise<{ beforeIds: ReadonlySet<string>; passed: PassedChapter[] }> {
  const { beforeIds, passed } = await loadPassed(search);
  return { beforeIds, passed: passed.map(({ level: _level, ...chapter }) => chapter) };
}

function rankOf({ level }: Pick<Leveled, "level">): number {
  return level ? getBandRank(level) : -1;
}

/** The ones right before the start: the rest of the band they start inside, or the band below. */
export async function listPassedBeforeStart(search: PassedSearch): Promise<PassedChapter[]> {
  const { passed } = await loadPassed(search);
  const highest = Math.max(...passed.map((chapter) => rankOf(chapter)));

  return passed.flatMap(({ level, ...chapter }) =>
    rankOf({ level }) === highest ? [chapter] : [],
  );
}
