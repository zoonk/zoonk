import { type TopicLevel } from "../../library/exams/topic-frequency";
import { averageWeight } from "./area-shares";
import { getSkillArea } from "./graph-areas";
import { type PlanGraph, type PlanGraphSkill } from "./plan-state";
import { scoreAskedTopics } from "./topic-weights";

/**
 * People who never studied for one already get about two thirds of a written test's points, and a
 * fifth of a five-option question's, so it leaves less than half as much to win. The writing the
 * plan has the learner practice wins half of that, and its lessons the rest.
 */
const WON_BY_WRITING_LESSONS = 0.2;

/** A subject the notice splits into official domains is worth each domain's share of it. */
function splitDomains(skills: readonly PlanGraphSkill[]) {
  const domains = Map.groupBy(skills, (skill) => skill.domain?.name ?? null);
  const shares = [...domains].map(([, own]) => own[0]?.domain?.share ?? 1);
  const total = shares.reduce((sum, share) => sum + share, 0);

  return [...domains.values()].map((own, index) => ({
    share: total > 0 ? (shares[index] ?? 0) / total : 0,
    skills: own,
  }));
}

/**
 * How much of the exam each topic's lessons can win: its subject's share of the score, split among
 * the subject's topics by how much past papers asked each one. How many lessons a topic holds says
 * nothing about that. A test whose notice splits no score goes by the topics alone.
 */
export function getExamWorth({
  graph,
  scoredAreas,
  topicLevels,
  weighted,
  writtenAreas,
}: {
  /** With the weights the plan's own graph gave its topics. */
  graph: PlanGraph;
  scoredAreas?: ReadonlySet<string>;
  topicLevels: readonly TopicLevel[];
  /** The same topics once each subject's average weight is its share of the exam. */
  weighted: PlanGraph;
  /** The subjects the exam asks only as a text to write. */
  writtenAreas?: ReadonlySet<string>;
}): Map<string, number> {
  const scores = scoreAskedTopics({ graph, levels: topicLevels });

  if (!scoredAreas) {
    return scores;
  }

  const areas = Map.groupBy(weighted.skills, (skill) => getSkillArea(skill));

  return new Map(
    [...areas].flatMap(([area, subject]) => {
      const worth = averageWeight(subject) * (writtenAreas?.has(area) ? WON_BY_WRITING_LESSONS : 1);

      return splitDomains(subject).flatMap(({ share, skills }) => {
        const total = skills.reduce((sum, { skillId }) => sum + (scores.get(skillId) ?? 0), 0);

        return skills.map(
          ({ skillId }) =>
            [
              skillId,
              total > 0 ? (worth * share * (scores.get(skillId) ?? 0)) / total : 0,
            ] as const,
        );
      });
    }),
  );
}
