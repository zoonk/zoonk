import { type CodeCheckResult, type TaskCodeChecks } from "@/lib/types";
import {
  type GoalConnectionsInput,
  type GoalConnectionsParams,
  writeGoalConnections,
} from "@zoonk/ai/tasks/curriculum/goal-connections";

/** Each skill's sentence next to its name, as the learner meets it under the lesson's title. */
export type GoalConnectionsEvalOutput = {
  connections: { connection: string | null; key: string; skill: string }[];
};

/** Production's normalized sentences, in the plan's order. */
export async function generateGoalConnections(
  input: GoalConnectionsInput & Pick<GoalConnectionsParams, "model" | "reasoning" | "useFallback">,
) {
  const result = await writeGoalConnections(input);

  const data: GoalConnectionsEvalOutput = {
    connections: input.skills.map((skill) => ({
      connection: result.data[skill.key] ?? null,
      key: skill.key,
      skill: skill.name,
    })),
  };

  return { ...result, data };
}

/** "z. B." and "p. ex." end a segment early; a segment ending on a one- or two-letter word joins the next. */
const ABBREVIATION_END = /(?:^|[\s(])\p{L}{1,2}\.$/u;

function countSentences(text: string, language: string): number {
  const segments = [...new Intl.Segmenter(language, { granularity: "sentence" }).segment(text)]
    .map((segment) => segment.segment.trim())
    .filter((segment) => /\p{L}/u.test(segment));

  return segments.filter((segment, index) => {
    const previous = segments[index - 1];
    return index === 0 || !previous || !ABBREVIATION_END.test(previous);
  }).length;
}

function skillProblems({
  entry,
  language,
  skill,
}: {
  entry: GoalConnectionsEvalOutput["connections"][number] | undefined;
  language: string;
  skill: GoalConnectionsInput["skills"][number];
}): { criterion: "phoneLine" | "settles"; problem: string }[] {
  if (!entry) {
    return [{ criterion: "settles", problem: `${skill.key}: left out` }];
  }

  if (entry.connection === null) {
    return skill.neededBy.length > 0
      ? [
          {
            criterion: "settles",
            problem: `${skill.key}: null, though ${skill.neededBy.join(", ")} build on it`,
          },
        ]
      : [];
  }

  const sentences = countSentences(entry.connection, language);

  return sentences > 1
    ? [{ criterion: "phoneLine", problem: `${skill.key}: ${sentences} sentences` }]
    : [];
}

/** Every requested skill answered, one sentence each, and no null for a skill later skills need. */
export const checkGoalConnections: TaskCodeChecks = ({ output, testCase }): CodeCheckResult => {
  const input = testCase.userInput as GoalConnectionsInput;
  const written = JSON.parse(output) as GoalConnectionsEvalOutput;
  const entries = new Map(written.connections.map((entry) => [entry.key, entry]));

  const found = input.skills.map((skill) =>
    skillProblems({ entry: entries.get(skill.key), language: input.language, skill }),
  );

  const problems = found.flat();

  return {
    criteria: [...new Set(problems.map((item) => item.criterion))],
    judgedOutput: output,
    passed: found.filter((items) => items.length === 0).length,
    problems: problems.map((item) => item.problem),
    total: input.skills.length,
  };
};
