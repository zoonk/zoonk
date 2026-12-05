import { MS_PER_DAY, MS_PER_MINUTE } from "@zoonk/utils/date";
import { describe, expect, it } from "vitest";
import { type RecentActivity, buildActivitySignals } from "./activity-signals";

type ActivityAttempt = RecentActivity["attempts"][number];
type ActivityMistake = RecentActivity["mistakes"][number];

const MONDAY = Date.UTC(2026, 8, 21);

const PERCENTAGES = { id: "skill-percentages", name: "Percentages" };
const FRACTIONS = { id: "skill-fractions", name: "Fractions" };

function session({
  day,
  hour,
  id,
  results,
  skillId = PERCENTAGES.id,
}: {
  day: number;
  hour: number;
  id: string;
  results: boolean[];
  skillId?: string;
}): ActivityAttempt[] {
  const start = MONDAY + day * MS_PER_DAY + hour * 60 * MS_PER_MINUTE;

  return results.map((isCorrect, index) => ({
    answeredAt: new Date(start + index * MS_PER_MINUTE),
    hour,
    isCorrect,
    localDate: new Date(MONDAY + day * MS_PER_DAY),
    skillId,
    studySessionId: id,
  }));
}

function activity(fields: Partial<RecentActivity>): RecentActivity {
  return {
    attempts: [],
    dailyMinutes: 30,
    mistakes: [],
    skills: [PERCENTAGES, FRACTIONS],
    studyDays: [],
    windowDays: 7,
    ...fields,
  };
}

describe(buildActivitySignals, () => {
  it("names the weakest skills of the goal with their mistakes and examples", () => {
    const mistakes: ActivityMistake[] = [
      {
        cause: "gap",
        skillId: PERCENTAGES.id,
        snapshot: { answer: "34%", correctAnswer: "75%", question: "What is 3/4 as a percentage?" },
      },
      {
        cause: "trap",
        skillId: PERCENTAGES.id,
        snapshot: { answer: "$100", question: "A price rises 10% then drops 10%. Now?" },
      },
    ];

    const signals = buildActivitySignals(
      activity({
        attempts: [
          ...session({ day: 0, hour: 20, id: "a", results: [false, true, false, true] }),
          ...session({
            day: 1,
            hour: 20,
            id: "b",
            results: [true, true, true, true],
            skillId: FRACTIONS.id,
          }),
          ...session({ day: 1, hour: 21, id: "c", results: [true], skillId: "skill-other-goal" }),
        ],
        mistakes,
      }),
    );

    expect(signals.weakSkills).toStrictEqual([PERCENTAGES]);

    expect(signals.text).toContain(
      [
        "Skills with the most trouble:",
        "- Percentages: 2 of 4 right, 2 mistakes (1 content gap, 1 fell for a trap)",
        "Recent mistakes on Percentages:",
        '- "What is 3/4 as a percentage?": answered "34%", right answer "75%"',
        '- "A price rises 10% then drops 10%. Now?": answered "$100"',
      ].join("\n"),
    );
  });
});
