import { cutLevel } from "../path/cut-path-stages";
import { type CutPathStage } from "../path/keep-stages";
import { runsOf } from "../path/lesson-blocks";
import { type PlanGraph } from "../path/plan-state";

type LinkTopic = { lessons: number; name: string };

export type LinkStage = { lessons: number; topics: LinkTopic[] };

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
 * A shared plan's public topics cut into the stages a newcomer's plan starts with: blocks of up to
 * four lessons of one topic, three blocks a stage, as the plan's own path is cut.
 */
export function cutLinkStages(skills: PlanGraph["skills"]): LinkStage[] {
  const items = skills.map((skill): TopicLesson => ({
    chapterId: null,
    key: `skill:${skill.skillId}`,
    lessons: skill.lessons,
    name: skill.name,
    round: skill.round,
    skillId: skill.skillId,
    status: "todo",
  }));

  return cutLevel(items).map((stage) => toLinkStage(stage));
}
