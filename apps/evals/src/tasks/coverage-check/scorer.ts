import { getTestCaseLanguage } from "@/lib/case-languages";
import { createFixedScore } from "@/lib/score";
import { type TaskScorer } from "@/lib/types";
import { findVerbFormProblems } from "@/lib/verb-form";
import { type checkCoverage } from "@zoonk/ai/tasks/curriculum/coverage-check";
import { normalizeString } from "@zoonk/utils/string";

type WeightRange = { max: number; min: number };

export type CoverageCheckExpected = {
  gaps: string[];
  examWeights?: (WeightRange & { key: string })[];
  /** Each gap's course key, in the order of `gaps`. */
  gapCourses?: string[];
  gapWeights?: WeightRange[];
  /** Each gap's size in lessons, in the order of `gaps`: about the size of its neighbors. */
  gapLessons?: WeightRange[];
  placements?: { area?: string; key: string; topics: string[] }[];
};

type Output = Awaited<ReturnType<typeof checkCoverage>>["data"];
type Flagged = Output["missing"][number];

const MIN_SCORE = 6;
const MAX_SCORE = 10;

function comparable(text: string): string {
  return normalizeString(text)
    .replaceAll(/[^\p{L}\p{N} ]/gu, " ")
    .replaceAll(/\s+/gu, " ")
    .trim();
}

function matchesLine({ line, quote }: { line: string; quote: string }): boolean {
  const a = comparable(line);
  const b = comparable(quote);
  return a.length > 0 && b.length > 0 && (a.includes(b) || b.includes(a));
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}

function toF1({ hits, found, total }: { found: number; hits: number; total: number }) {
  if (total === 0 && found === 0) {
    return 1;
  }

  const recall = total === 0 ? 1 : hits / total;
  const precision = found === 0 ? 0 : hits / found;
  return recall + precision === 0 ? 0 : (2 * recall * precision) / (recall + precision);
}

function isInRange({ range, weight }: { range: WeightRange | undefined; weight: number | null }) {
  return range !== undefined && weight !== null && weight >= range.min && weight <= range.max;
}

function scoreGaps({ expected, flagged }: { expected: CoverageCheckExpected; flagged: Flagged[] }) {
  const quotes = flagged.map((skill) => skill.syllabusLine);
  const hits = quotes.filter((quote) => expected.gaps.some((line) => matchesLine({ line, quote })));
  const falseAlarms = quotes.filter((quote) => !hits.includes(quote));

  const found = expected.gaps.filter((line) =>
    quotes.some((quote) => matchesLine({ line, quote })),
  );

  const missed = expected.gaps.filter((line) => !found.includes(line));

  const details = [
    missed.length > 0 && `Missed: ${missed.join("; ")}.`,
    falseAlarms.length > 0 && `False alarms: ${falseAlarms.join("; ")}.`,
  ].filter(Boolean);

  return {
    details,
    f1: toF1({ found: quotes.length, hits: hits.length, total: expected.gaps.length }),
    falseAlarms,
    found,
  };
}

function scoreWeightChanges({
  expected,
  weightChanges,
}: {
  expected: NonNullable<CoverageCheckExpected["examWeights"]>;
  weightChanges: Output["examWeights"];
}) {
  const hits = weightChanges.filter((change) =>
    isInRange({
      range: expected.find((item) => item.key === change.key),
      weight: change.examWeight,
    }),
  );

  const wrong = weightChanges
    .filter((change) => !hits.includes(change))
    .map((change) => `${change.key} → ${change.examWeight}`);

  const missed = expected
    .filter((item) => !hits.some((change) => change.key === item.key))
    .map((item) => item.key);

  const details = [
    missed.length > 0 && `Weights not corrected: ${missed.join(", ")}.`,
    wrong.length > 0 && `Wrong weight changes: ${wrong.join(", ")}.`,
  ].filter(Boolean);

  return {
    details,
    f1: toF1({ found: weightChanges.length, hits: hits.length, total: expected.length }),
  };
}

type GapScore = { details: string[]; share: number };

/** The share of the found gaps whose skill `isRight` accepts, and the lines it doesn't. */
function scoreFoundGaps({
  expected,
  flagged,
  isRight,
  problem,
}: {
  expected: CoverageCheckExpected;
  flagged: Flagged[];
  isRight: (skill: Flagged, index: number) => boolean;
  problem: string;
}): GapScore {
  const checked = expected.gaps.flatMap((line, index) => {
    const skill = flagged.find((item) => matchesLine({ line, quote: item.syllabusLine }));
    return skill ? [{ line, ok: isRight(skill, index) }] : [];
  });

  const off = checked.filter((item) => !item.ok).map((item) => item.line);

  return {
    details: off.length > 0 ? [`${problem}: ${off.join("; ")}.`] : [],
    share: checked.length === 0 ? 1 : (checked.length - off.length) / checked.length,
  };
}

function scoreGapFields({
  expected,
  flagged,
}: {
  expected: CoverageCheckExpected;
  flagged: Flagged[];
}): GapScore[] {
  const { gapCourses, gapLessons, gapWeights } = expected;

  return [
    gapWeights &&
      scoreFoundGaps({
        expected,
        flagged,
        isRight: (skill, index) =>
          isInRange({ range: gapWeights[index], weight: skill.examWeight }),
        problem: "Gap weights out of range",
      }),
    gapCourses &&
      scoreFoundGaps({
        expected,
        flagged,
        isRight: (skill, index) => skill.course === gapCourses[index],
        problem: "Gaps in another discipline's course",
      }),
    gapLessons &&
      scoreFoundGaps({
        expected,
        flagged,
        isRight: (skill, index) =>
          isInRange({ range: gapLessons[index], weight: skill.estimatedLessons }),
        problem: "Gap sizes out of range",
      }),
  ].filter((item) => item !== undefined);
}

function scorePlacements({
  expected,
  placements,
}: {
  expected: NonNullable<CoverageCheckExpected["placements"]>;
  placements: Output["placements"];
}) {
  const wanted = expected.flatMap((item) => item.topics.map((topic) => ({ key: item.key, topic })));

  const placed = placements.flatMap((item) =>
    item.topics.map((topic) => ({ key: item.key, topic })),
  );

  const isWanted = (entry: { key: string; topic: string }) =>
    wanted.some(
      (item) => item.key === entry.key && matchesLine({ line: item.topic, quote: entry.topic }),
    );

  const hits = placed.filter((entry) => isWanted(entry));

  const missed = wanted.filter(
    (item) =>
      !hits.some(
        (hit) => hit.key === item.key && matchesLine({ line: item.topic, quote: hit.topic }),
      ),
  );

  const unexpected = placements.filter((item) => !expected.some((other) => other.key === item.key));
  const areas = expected.filter((item) => item.area !== undefined);

  const wrongAreas = areas.filter(
    (item) => placements.find((placement) => placement.key === item.key)?.area !== item.area,
  );

  const details = [
    missed.length > 0 &&
      `Topics not placed: ${missed.map((item) => `${item.key}: ${item.topic}`).join("; ")}.`,
    unexpected.length > 0 &&
      `Unexpected placements: ${unexpected.map((item) => item.key).join(", ")}.`,
    wrongAreas.length > 0 &&
      `Not placed in their subject: ${wrongAreas.map((item) => `${item.key} → ${item.area}`).join("; ")}.`,
  ].filter(Boolean);

  const areaHits = areas.length - wrongAreas.length;

  return {
    details,
    f1: toF1({
      found: hits.length + areaHits + unexpected.length,
      hits: hits.length + areaHits,
      total: wanted.length + areas.length,
    }),
  };
}

export const scoreCoverageCheck: TaskScorer<CoverageCheckExpected> = ({ output, testCase }) => {
  const { expected } = testCase;

  if (!expected) {
    throw new Error("Coverage-check test cases require the expected gaps.");
  }

  const { examWeights, missing: flagged, placements } = JSON.parse(output) as Output;
  const gaps = scoreGaps({ expected, flagged });

  const edits = expected.examWeights ?? (testCase.userInput.goalKind === "exam" ? [] : undefined);

  if (expected.gaps.length === 0 && !edits && !expected.placements) {
    return createFixedScore({
      conclusion: gaps.details.length === 0 ? "None" : gaps.details.join(" "),
      score: Math.max(MIN_SCORE, MAX_SCORE - gaps.falseAlarms.length),
    });
  }

  const weights = edits
    ? scoreWeightChanges({ expected: edits, weightChanges: examWeights })
    : null;

  const gapScores = scoreGapFields({ expected, flagged });

  const placed = expected.placements
    ? scorePlacements({ expected: expected.placements, placements })
    : null;

  const forms = findVerbFormProblems({
    language: getTestCaseLanguage(testCase),
    texts: flagged.map((skill) => skill.name),
  });

  const formShare = flagged.length === 0 ? 1 : (flagged.length - forms.length) / flagged.length;

  const parts = [
    gaps.f1,
    weights?.f1,
    ...gapScores.map((item) => item.share),
    placed?.f1,
    formShare,
  ].filter((part) => part !== undefined);

  const quality = parts.reduce((total, part) => total + part, 0) / parts.length;
  const score = round(MIN_SCORE + (MAX_SCORE - MIN_SCORE) * quality);

  const details = [
    ...gaps.details,
    ...(weights?.details ?? []),
    ...gapScores.flatMap((item) => item.details),
    ...(placed?.details ?? []),
    ...forms,
  ];

  return createFixedScore({
    conclusion:
      score === MAX_SCORE
        ? "None"
        : `Found ${gaps.found.length} of ${expected.gaps.length} gaps with ${gaps.falseAlarms.length} false alarms. ${details.join(" ")}`,
    score,
  });
};
