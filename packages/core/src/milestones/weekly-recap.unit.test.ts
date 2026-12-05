import { describe, expect, it } from "vitest";
import { type SkillAnswer, findBiggestTurnaround } from "./weekly-recap";

const MONDAY = new Date("2026-09-28T00:00:00Z");

function day(offset: number) {
  return new Date(MONDAY.getTime() + offset * 86_400_000);
}

function answer(skillId: string, offset: number, isCorrect: boolean, minute = 0): SkillAnswer {
  const localDate = day(offset);

  return {
    answeredAt: new Date(localDate.getTime() + minute * 60_000),
    isCorrect,
    localDate,
    skillId,
  };
}

describe(findBiggestTurnaround, () => {
  it("finds the skill that grew the most and the days it was remembered", () => {
    const answers = [
      answer("proportions", 0, false),
      answer("proportions", 0, true, 1),
      answer("proportions", 0, false, 2),
      answer("proportions", 2, true),
      answer("proportions", 5, true),
      answer("proportions", 5, true, 1),
      answer("steady", 0, true),
      answer("steady", 3, true),
    ];

    const turnaround = findBiggestTurnaround({ answers, weekStart: MONDAY });

    expect(turnaround).toMatchObject({
      from: 1 / 3,
      rememberedOn: [day(2), day(5)],
      skillId: "proportions",
      to: 1,
    });

    expect(turnaround?.points.map((point) => point.accuracy)).toStrictEqual([
      1 / 3,
      null,
      1,
      null,
      null,
      1,
      null,
    ]);
  });

  it("tells nothing when no skill grew enough", () => {
    expect(
      findBiggestTurnaround({
        answers: [answer("a", 0, true), answer("a", 1, true)],
        weekStart: MONDAY,
      }),
    ).toBeNull();
  });
});
