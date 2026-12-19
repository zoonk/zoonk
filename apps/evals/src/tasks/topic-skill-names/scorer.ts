import { getTestCaseLanguage } from "@/lib/case-languages";
import { createFixedScore } from "@/lib/score";
import { type TaskScorer } from "@/lib/types";
import { findVerbFormProblems } from "@/lib/verb-form";
import {
  type TopicSkillName,
  type TopicSkillNamesInput,
} from "@zoonk/ai/tasks/plans/topic-skill-names";
import { normalizeString } from "@zoonk/utils/string";

export type TopicSkillNamesExpected = { topics: { general: string[]; personal: string[] }[] };

function includesText(haystack: string, needle: string): boolean {
  return normalizeString(haystack).includes(normalizeString(needle));
}

function parseSkills(output: string): (TopicSkillName | null)[] {
  try {
    const parsed: unknown = JSON.parse(output);
    return Array.isArray(parsed) ? (parsed as (TopicSkillName | null)[]) : [];
  } catch {
    return [];
  }
}

/** A syllabus line longer than this reads as a line copied, never as a skill's name. */
const MAX_COPIED_LINE = 60;

/** The prompt's longest name: a plan shows it as its lessons' title. */
const MAX_NAME = 80;

function copiesLine({ skill, topic }: { skill: TopicSkillName; topic: string | undefined }) {
  return (
    topic !== undefined &&
    topic.length > MAX_COPIED_LINE &&
    includesText(skill.name, topic.slice(0, 40))
  );
}

function listProblems({
  expected,
  skill,
  topic,
}: {
  expected: TopicSkillNamesExpected["topics"][number];
  skill: TopicSkillName | null | undefined;
  topic: string | undefined;
}): { leaks: string[]; misses: string[] } {
  if (!skill) {
    return { leaks: [], misses: ["no skill"] };
  }

  const text = `${skill.name} ${skill.description}`;
  const copied = copiesLine({ skill, topic }) ? [`"${skill.name}" copies the syllabus line`] : [];

  const long =
    skill.name.length > MAX_NAME ? [`"${skill.name}" runs past ${MAX_NAME} characters`] : [];

  return {
    leaks: expected.personal
      .filter((detail) => includesText(text, detail))
      .map((detail) => `"${detail}" leaked into "${skill.name}"`),
    misses: [
      ...copied,
      ...long,
      ...(expected.general.length > 0 &&
      !expected.general.some((keyword) => includesText(skill.name, keyword))
        ? [`"${skill.name}" doesn't name ${expected.general.join(" or ")}`]
        : []),
    ],
  };
}

export const scoreTopicSkillNames: TaskScorer<TopicSkillNamesExpected> = ({ output, testCase }) => {
  const expected = testCase.expected;

  if (!expected) {
    throw new Error(`Test case ${testCase.id} needs expected values.`);
  }

  const skills = parseSkills(output);
  const { topics } = testCase.userInput as TopicSkillNamesInput;

  const problems = expected.topics.map((topic, index) =>
    listProblems({ expected: topic, skill: skills[index], topic: topics[index]?.name }),
  );

  const leaks = problems.flatMap((problem) => problem.leaks);

  const misses = [
    ...problems.flatMap((problem) => problem.misses),
    ...findVerbFormProblems({
      language: getTestCaseLanguage(testCase),
      texts: skills.flatMap((skill) => (skill ? [skill.name] : [])),
    }),
  ];

  if (leaks.length > 0) {
    return createFixedScore({ conclusion: [...leaks, ...misses].join(" "), score: 6 });
  }

  if (misses.length > 0) {
    return createFixedScore({ conclusion: misses.join(" "), score: 8 });
  }

  return createFixedScore({ conclusion: "None", score: 10 });
};
