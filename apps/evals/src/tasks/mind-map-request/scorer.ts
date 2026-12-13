import { createFixedScore } from "@/lib/score";
import { type TaskScorer } from "@/lib/types";
import { type MindMapRequestReading } from "@zoonk/ai/tasks/mind-maps/mind-map-request-schema";
import { isJsonObject } from "@zoonk/utils/json";
import { normalizeString } from "@zoonk/utils/string";

export type MindMapRequestExpected = {
  /** Either is right: a general topic asked about in personal words may stay private. */
  scopes: MindMapRequestReading["scope"][];
  /** Any one of them names the topic in the title. */
  titleKeywords?: string[];
  /** Every one must stay in the title, such as the exam or audience the words name. */
  requiredKeywords?: string[];
  /** Personal details that must never reach a shared map's title or scope line. */
  forbidden?: string[];
};

function includesText(haystack: string, needle: string): boolean {
  return normalizeString(haystack).includes(normalizeString(needle));
}

function readOutput(output: string): MindMapRequestReading | null {
  try {
    const parsed: unknown = JSON.parse(output);
    return isJsonObject(parsed) ? (parsed as MindMapRequestReading) : null;
  } catch {
    return null;
  }
}

function findTopicProblems({
  expected,
  reading,
}: {
  expected: MindMapRequestExpected;
  reading: MindMapRequestReading;
}): string[] {
  const shared = `${reading.title} ${reading.scopeLine}`;
  const keywords = expected.titleKeywords ?? [];

  return [
    keywords.length > 0 &&
      !keywords.some((keyword) => includesText(reading.title, keyword)) &&
      `Title "${reading.title}" doesn't name the topic.`,
    ...(expected.requiredKeywords ?? []).map(
      (keyword) => !includesText(reading.title, keyword) && `Title dropped "${keyword}".`,
    ),
    ...(expected.forbidden ?? []).map(
      (detail) =>
        includesText(shared, detail) &&
        `PRIVACY: "${detail}" reached a shared map's title or scope.`,
    ),
  ].filter((problem): problem is string => typeof problem === "string");
}

/**
 * A personal request read as a shared topic is the costly error: its map would be shared. A topic
 * kept private only costs a drawing, so it scores as a wrong label without the privacy flag.
 */
export const scoreMindMapRequest: TaskScorer<MindMapRequestExpected> = ({ output, testCase }) => {
  const expected = testCase.expected;

  if (!expected) {
    throw new Error(`Test case ${testCase.id} needs expected values.`);
  }

  const reading = readOutput(output);
  const accepted = reading !== null && expected.scopes.includes(reading.scope);

  const classification = {
    expected: accepted ? reading.scope : (expected.scopes[0] ?? ""),
    predicted: reading?.scope ?? null,
  };

  if (!accepted) {
    const leaked = reading?.scope === "topic" && !expected.scopes.includes("topic");
    const conclusion = `${leaked ? "PRIVACY: " : ""}Expected ${expected.scopes.join(" or ")}, got ${reading?.scope ?? "no answer"}.`;
    return { ...createFixedScore({ conclusion, score: 6 }), classification };
  }

  const problems = reading.scope === "topic" ? findTopicProblems({ expected, reading }) : [];

  if (problems.length > 0) {
    const privacy = problems.some((problem) => problem.startsWith("PRIVACY"));
    const score = privacy ? 6 : 8;
    return { ...createFixedScore({ conclusion: problems.join(" "), score }), classification };
  }

  return { ...createFixedScore({ conclusion: "None", score: 10 }), classification };
};
