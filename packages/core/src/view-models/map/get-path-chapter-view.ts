import "server-only";
import { type Goal, prisma } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { cacheTag } from "next/cache";
import { getUserProgressCacheTag, getUserSubscriptionCacheTag } from "../../cache/tags";
import { arePhaseChallengesRequired } from "../../checkpoints/_utils/phase-challenge-access";
import {
  getGoalContentLanguage,
  inLearnerScript,
} from "../../language/reading-script/_utils/learner-script";
import { type GoalPlan, getMistakeSkillIds } from "../../learner/_utils/goal-skill-graph";
import { getAnswerTimeZone } from "../../learner/_utils/owned-goal";
import { readGoalPlan } from "../../learner/_utils/read-goal-plan";
import { toSkillStatus } from "../../learner/_utils/skill-status";
import { getRequestInstant } from "../../learner/facts/request-instant";
import { readSavedPlan } from "../../learner/facts/saved-plan";
import { readActiveSubscription } from "../../learner/facts/subscription";
import { countSkillStates } from "../../learner/mastery-state";
import { loadBlockedTestOutChapters } from "../../learner/test-out/_utils/offer-eligibility";
import { listFinishedLessonIds } from "../../lesson-player/_utils/lesson-runs";
import { openVisibleMistakeWhere } from "../../mistakes/_utils/visible-mistake";
import { chapterSelection } from "../../plans/_utils/chapter-selection";
import { NO_CONNECTIONS, readGoalConnections } from "../../plans/goal-connections";
import { type PathItem, readPathItems } from "../../plans/path/path-items";
import {
  getPathPhaseStates,
  isPathLesson,
  isPathLessonFinished,
} from "../../plans/path/path-progress";
import { parsePlanPhases } from "../../plans/path/plan-state";
import { resolveViewGoal } from "../_utils/resolve-view-goal";
import { buildChapterLessons, buildChapterSummaries } from "../chapter/_utils/chapter-lessons";
import { loadChapterContent } from "../chapter/_utils/load-chapter-content";
import { releaseChapterLocation } from "../chapter/_utils/release-chapter";
import { type MapSkill } from "./map-contract";
import { type PathChapterView } from "./path-chapter-contract";

export type PathChapterViewResult =
  | { chapter: PathChapterView; status: "ready" }
  | { status: "noGoal" | "notFound" | "unauthorized" };

async function loadChapterProgress({
  goal,
  nodes,
  now,
  skillIds,
}: {
  goal: Goal;
  nodes: GoalPlan["skills"];
  now: Date;
  skillIds: string[];
}) {
  const [skills, progress] =
    skillIds.length > 0
      ? await Promise.all([
          prisma.skill.findMany({
            select: { description: true, id: true, name: true },
            where: { id: { in: skillIds } },
          }),
          prisma.learnerSkill.findMany({
            where: { skillId: { in: skillIds }, userId: goal.userId },
          }),
        ])
      : [[], []];

  const byId = new Map(skills.map((skill) => [skill.id, skill]));
  const learnerById = new Map(progress.map((row) => [row.skillId, row]));

  const mapSkills = nodes.flatMap((node): MapSkill[] => {
    const text = byId.get(node.id);

    if (!text) {
      return [];
    }

    const { fading, retrievability, state } = toSkillStatus({
      learnerSkill: learnerById.get(node.id),
      now,
    });

    return [
      {
        description: text.description,
        fading,
        name: text.name,
        prerequisiteIds: [...node.prerequisiteIds],
        retrievability,
        skillId: node.id,
        state,
      },
    ];
  });

  return {
    mapSkills,
    studied: new Set(progress.filter((row) => row.reps > 0).map((row) => row.skillId)),
  };
}

function locateChapter({
  chapterId,
  items,
  plan,
  phase,
}: {
  chapterId: string;
  items: PathItem[];
  plan: GoalPlan;
  phase: number | null;
}) {
  const inChapter = items.filter((item) => item.chapterId === chapterId);
  const itemSkills = new Set(inChapter.flatMap((item) => item.skillId ?? []));

  const nodes = plan.skills.filter(
    (skill) => skill.areaId === chapterId || itemSkills.has(skill.id),
  );

  const chapters = [...new Set(items.flatMap((item) => item.chapterId ?? []))];
  const index = chapters.indexOf(chapterId);

  if (index === -1) {
    return null;
  }

  const done = inChapter.length > 0 && inChapter.every((item) => isPathLessonFinished(item));
  const next = items.find((item) => item.phase === phase && item.status === "todo");
  const pendingState = next?.chapterId === chapterId ? ("current" as const) : ("upcoming" as const);

  return {
    nextChapterId: chapters[index + 1] ?? null,
    nodes,
    position: index + 1,
    state: done ? ("done" as const) : pendingState,
  };
}

export async function getPathChapterView({
  chapterId,
  goalId,
}: {
  chapterId: string;
  goalId?: string;
}): Promise<PathChapterViewResult> {
  "use cache: private";

  const resolved = await resolveViewGoal(goalId);

  if (resolved.status !== "ready") {
    return resolved;
  }

  if (!isUuid(chapterId)) {
    return { status: "notFound" };
  }

  const { goal } = resolved;

  const [path, plan, now, saved, phaseChallengesRequired] = await Promise.all([
    readPathItems(goal.userId, goal.id),
    readGoalPlan(goal.id),
    getRequestInstant(),
    readSavedPlan(goal.userId, goal.id),
    arePhaseChallengesRequired({
      goalKind: goal.kind,
      readSubscription: readActiveSubscription,
      userId: goal.userId,
    }),
  ]);

  const items = (path ?? []).filter((item) => isPathLesson(item));

  const { current } = getPathPhaseStates({
    items: path ?? [],
    phaseChallengesRequired,
    phases: parsePlanPhases(saved?.phases).length,
  });

  const planned = locateChapter({ chapterId, items, phase: current, plan });
  const location = planned ?? (await releaseChapterLocation({ chapterId, goal, saved }));

  if (!location) {
    return { status: "notFound" };
  }

  const { chapter, lessons, numbering } = await loadChapterContent({ chapterId, goal });

  if (!chapter) {
    return { status: "notFound" };
  }

  const skillIds = [
    ...new Set([
      ...location.nodes.map((skill) => skill.id),
      ...lessons.flatMap((lesson) => lesson.skillIds),
    ]),
  ];

  const inScope = getMistakeSkillIds(plan.skills).filter((id) => skillIds.includes(id));

  cacheTag(getUserSubscriptionCacheTag(goal.userId), getUserProgressCacheTag(goal.userId));

  const [{ mapSkills, studied }, finishedLessonIds, open, blocked] = await Promise.all([
    loadChapterProgress({ goal, nodes: location.nodes, now, skillIds }),
    listFinishedLessonIds({ lessonIds: lessons.map((lesson) => lesson.id), userId: goal.userId }),
    inScope.length > 0
      ? prisma.mistake.count({
          where: { ...openVisibleMistakeWhere, skillId: { in: inScope }, userId: goal.userId },
        })
      : 0,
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
    activeLessonIds: [],
    chapterId,
    connections: goal.kind === "learn" ? readGoalConnections(saved?.graph) : NO_CONNECTIONS,
    finishedLessonIds,
    items,
    lessons,
    studied,
  }).map((lesson) => ({
    ...lesson,
    plan: lesson.plan === "planned" ? ("planned" as const) : ("notPlanned" as const),
  }));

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
        counts: countSkillStates(mapSkills),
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
        skills: mapSkills,
        summaries: buildChapterSummaries({ lessons, states: lessonStates }),
        testOut: {
          available: Boolean(planned) && location.state !== "done" && !blocked.has(chapterId),
        },
      },
      status: "ready" as const,
    },
    { language: getGoalContentLanguage(goal), userId: goal.userId },
  );
}
