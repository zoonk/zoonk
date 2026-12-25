import "server-only";
import { type Goal } from "@zoonk/db";
import {
  getGoalContentLanguage,
  inLearnerScript,
} from "../../../language/reading-script/_utils/learner-script";
import { type GoalPlan } from "../../../learner/_utils/goal-skill-graph";
import { getAnswerTimeZone } from "../../../learner/_utils/owned-goal";
import { getRequestInstant } from "../../../learner/facts/request-instant";
import { type SavedPlan } from "../../../learner/facts/saved-plan";
import { countSkillStates } from "../../../learner/mastery-state";
import { loadBlockedTestOutChapters } from "../../../learner/test-out/_utils/offer-eligibility";
import { listFinishedLessonIds } from "../../../lesson-player/_utils/lesson-runs";
import { countChapterMistakes } from "../../../mistakes/mistake-availability";
import { chapterSelection } from "../../../plans/_utils/chapter-selection";
import { NO_CONNECTIONS, readGoalConnections } from "../../../plans/goal-connections";
import { type PathItem } from "../../../plans/path/path-item";
import { type MapSkill } from "../../map/map-contract";
import { type ChapterView } from "../chapter-contract";
import { buildChapterLessons, buildChapterSummaries } from "./chapter-lessons";
import { listChapterClosers, orderByPlan } from "./chapter-path";
import { loadChapterContent } from "./load-chapter-content";

export type ChapterViewResult =
  | { chapter: ChapterView; status: "ready" }
  | { status: "noGoal" | "notFound" | "unauthorized" };

type ChapterItem = Pick<PathItem, "chapterId" | "kind" | "lessonId" | "status">;

export async function buildChapterView({
  activeLessonIds,
  chapterId,
  goal,
  items,
  loadSkills,
  location,
  path,
  plan,
  planned,
  saved,
}: {
  activeLessonIds: readonly string[];
  chapterId: string;
  goal: Goal;
  /** The plan's items that decide each lesson's order and state. */
  items: readonly ChapterItem[];
  loadSkills: (skillIds: string[]) => Promise<{ skills: MapSkill[]; studied: Set<string> }>;
  location: Pick<ChapterView["chapter"], "position" | "state"> &
    Pick<ChapterView, "nextChapterId"> & { skillIds: string[] };
  /** Every item of the path, closers included. */
  path: readonly ChapterItem[];
  plan: GoalPlan;
  planned: boolean;
  saved: SavedPlan | null;
}): Promise<ChapterViewResult> {
  const content = await loadChapterContent({ chapterId, goal });
  const { chapter, numbering } = content;
  const lessons = orderByPlan({ chapterId, items, lessons: content.lessons });

  if (!chapter) {
    return { status: "notFound" };
  }

  const skillIds = [
    ...new Set([...location.skillIds, ...lessons.flatMap((lesson) => lesson.skillIds)]),
  ];

  const now = await getRequestInstant();

  const [{ skills, studied }, finishedLessonIds, open, blocked] = await Promise.all([
    loadSkills(skillIds),
    listFinishedLessonIds({
      lessonIds: lessons.map((lesson) => lesson.id),
      organizationId: goal.organizationId,
      userId: goal.userId,
    }),
    countChapterMistakes({ goalId: goal.id, skillIds, userId: goal.userId }),
    loadBlockedTestOutChapters({
      chapterIds: [chapterId],
      goalId: goal.id,
      known: { goal, plan },
      now,
      timeZone: getAnswerTimeZone({ goal }),
      userId: goal.userId,
    }),
  ]);

  const lessonStates = buildChapterLessons({
    activeLessonIds,
    chapterId,
    connections: goal.kind === "learn" ? readGoalConnections(saved?.graph) : NO_CONNECTIONS,
    finishedLessonIds,
    items,
    lessons,
    studied,
  });

  const number = numbering({ chapterId, planPosition: location.position });

  return inLearnerScript(
    {
      chapter: {
        chapter: {
          chapterId: chapter.id,
          level: chapter.level,
          position: number.position,
          state: location.state,
          subject: number.subject && { key: number.subject.key, name: number.subject.shortName },
          title: chapter.title,
        },
        closers: listChapterClosers({ chapterId, items: path }),
        counts: countSkillStates(skills),
        goal: { displayName: goal.displayName, id: goal.id, kind: goal.kind, title: goal.title },
        lessonChange: chapterSelection({
          chapterId,
          goal,
          includeNewChapter: !planned,
          lessons,
          plan: saved,
        })?.change,
        lessons: lessonStates,
        mistakes: { open },
        nextChapterId: location.nextChapterId,
        skills,
        summaries: buildChapterSummaries({ lessons, states: lessonStates }),
        testOut: { available: planned && location.state !== "done" && !blocked.has(chapterId) },
      },
      status: "ready" as const,
    },
    { language: getGoalContentLanguage(goal), userId: goal.userId },
  );
}
