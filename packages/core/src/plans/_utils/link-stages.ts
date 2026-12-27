import "server-only";
import { type GoalKind, asc, db } from "@zoonk/db";
import { loadSkillPrerequisites } from "../../library/skills/skill-prerequisites";
import { mixSubjects } from "../path/chapter-order";
import { cutLevel } from "../path/cut-path-stages";
import { type CutPathStage } from "../path/keep-stages";
import { runsOf } from "../path/lesson-blocks";
import { orderStageChapters } from "../path/order-stage-chapters";
import { type PlanGraph, parsePlanSettings } from "../path/plan-state";
import { keepTeachingOrder } from "../path/skill-order";

type LinkTopic = { lessons: number; name: string };

export type LinkStage = { lessons: number; topics: LinkTopic[] };

type LinkSource = { id: string; lessons: number; name: string; round: number };

type TopicLesson = {
  chapterId: null;
  key: string;
  lessons: number;
  name: string;
  round: number;
  skillId: string;
  status: "todo";
};

function toTopic(slices: readonly TopicLesson[]): LinkTopic[] {
  const [first] = slices;

  return first
    ? [{ lessons: slices.reduce((sum, slice) => sum + slice.lessons, 0), name: first.name }]
    : [];
}

function toLinkStage(stage: CutPathStage<TopicLesson>): LinkStage {
  const slices = stage.blocks.flatMap((block) => block.items);
  const topics = runsOf(slices, (slice) => slice.skillId).flatMap((run) => toTopic(run));
  return { lessons: topics.reduce((sum, topic) => sum + topic.lessons, 0), topics };
}

/**
 * What a newcomer's plan is cut from: its topics, or an instrument's chapters, whose lessons each
 * teach a skill of their own.
 */
async function listLinkSources({ courseOutline, skills }: PlanGraph): Promise<LinkSource[]> {
  if (!courseOutline?.instrument) {
    return skills.map(({ lessons, name, round, skillId }) => ({
      id: skillId,
      lessons,
      name,
      round,
    }));
  }

  const chapters = await db.query.courseChapters.findMany({
    columns: {},
    orderBy: (row) => [asc(row.level), asc(row.position)],
    where: { courseId: courseOutline.courseId },
    with: {
      chapter: {
        columns: { id: true, title: true },
        with: { lessons: { columns: { lessonId: true } } },
      },
    },
  });

  return chapters.map(({ chapter }) => ({
    id: chapter.id,
    lessons: chapter.lessons.length,
    name: chapter.title,
    round: 0,
  }));
}

async function orderTopics({
  graph,
  items,
  kind,
}: {
  graph: PlanGraph;
  items: TopicLesson[];
  kind: GoalKind;
}): Promise<TopicLesson[]> {
  if (kind !== "learn") {
    return items;
  }

  const skillIds = graph.skills.map((skill) => skill.skillId);

  const prerequisites = keepTeachingOrder({
    prerequisites: await loadSkillPrerequisites(skillIds),
    skillIds,
  });

  const order = mixSubjects({ graph, prerequisites, settings: parsePlanSettings({}) });
  return order ? orderStageChapters({ items, order, prerequisites }) : items;
}

/**
 * A shared plan's public topics cut into the stages a newcomer's plan starts with: blocks of up to
 * four lessons of one topic, three blocks a stage, as the plan's own path is cut.
 */
export async function cutLinkStages({
  graph,
  kind,
}: {
  graph: PlanGraph;
  kind: GoalKind;
}): Promise<LinkStage[]> {
  const sources = await listLinkSources(graph);

  const items = sources.map(({ id, lessons, name, round }): TopicLesson => ({
    chapterId: null,
    key: `skill:${id}`,
    lessons,
    name,
    round,
    skillId: id,
    status: "todo",
  }));

  return cutLevel(await orderTopics({ graph, items, kind })).map((stage) => toLinkStage(stage));
}
