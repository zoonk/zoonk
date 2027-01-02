import { describe, expect, it } from "vitest";
import { type GivenQuestion } from "../work/assignment-content";
import { pickAnother, pickFirstTest, pickShort, pickTest } from "./pick-test";
import { findMostMissed, scoreStudent, tallyQuestion } from "./tally-test";
import { isTimeUp, moveClock, startClock } from "./test-clock";
import { FIRST_BLANK, dealSheets, getTestNumber } from "./test-rules";

const at = (time: string) => new Date(`2026-09-15T${time}Z`);

const item = (id: string, skillId: string, difficulty: number) => ({ difficulty, id, skillId });

const bank = [
  item("a1", "ratios", -1),
  item("a2", "ratios", -1),
  item("a3", "ratios", 0),
  item("a4", "ratios", 1),
  item("b1", "percents", -1),
  item("b2", "percents", 1),
];

function question(id: string, over: Partial<GivenQuestion> = {}): GivenQuestion {
  const made = {
    citation: null,
    content: {
      context: null,
      fixedOrder: true,
      image: null,
      options: ["24", "18", "40"].map((text, index) => ({
        isCorrect: index === 0,
        misconception: null,
        reason: "Three times as many.",
        text,
      })),
      question: "What do 15 cost?",
      select: 1,
      visual: null,
    },
    format: "multipleChoice",
    id,
    itemId: null,
    language: "en",
    picture: null,
    points: 1,
    set: null,
    skillId: "ratios",
    ...over,
  };

  return made as GivenQuestion;
}

const answer = (enrollmentId: string, questionId: string, picked: number | null) => ({
  enrollmentId,
  picked,
  points: picked === 0 ? 1 : 0,
  questionId,
  verdict: picked === 0 ? ("right" as const) : ("wrong" as const),
});

function swap(itemId: string, questions = [itemId], candidates = bank): string | null {
  return pickAnother({
    asked: { itemId, skillId: "ratios" },
    candidates,
    questions: questions.map((id) => ({ itemId: id })),
  });
}

describe("a draft from what was taught", () => {
  it("asks about every skill, easy before hard, and what the class hasn't met first", () => {
    const picked = pickTest({
      askedItemIds: new Set(["a1"]),
      candidates: bank,
      perSkill: 2,
      skillIds: ["ratios", "percents"],
    });

    expect(picked).toStrictEqual(["a2", "a3", "b1", "b2"]);
  });

  it("asks a skill once in the year's first test, however many topics have it", () => {
    const once = pickFirstTest({ candidates: bank, skillIds: ["ratios", "percents"] });
    const twice = pickFirstTest({ candidates: bank, skillIds: ["ratios", "ratios", "percents"] });

    expect(twice).toStrictEqual(once);
  });

  it("swaps for the same skill and level, and comes back around", () => {
    expect(swap("a1")).toBe("a2");
    expect(swap("a2")).toBe("a1");
    expect(swap("a1", ["a1", "a2"])).toBe("a3");
    expect(swap("a1", [], [item("a1", "ratios", -1)])).toBeNull();
  });

  it("keeps something on each skill in the shorter one", () => {
    const questions = [...bank].map(({ id, skillId }) => ({ id, skillId }));

    expect(pickShort(questions).map(({ id }) => id)).toStrictEqual(["a1", "a2", "b1"]);
  });
});

describe("whose sheet is whose", () => {
  it("gives neighbors different versions, and a short one to whoever needs it", () => {
    const sheets = dealSheets({
      enrollmentIds: ["ana", "bo", "cy"],
      fit: { cy: { isLarge: true, isShort: true } },
      isForAll: true,
      versions: ["A", "B", "S"],
    });

    expect(sheets.slice(0, 3)).toStrictEqual([
      { enrollmentId: "ana", isLarge: false, number: 1, variant: "A" },
      { enrollmentId: "bo", isLarge: false, number: 2, variant: "B" },
      { enrollmentId: "cy", isLarge: true, number: 3, variant: "S" },
    ]);

    expect(sheets[3]).toMatchObject({ enrollmentId: null, number: FIRST_BLANK });
  });

  it("names a test in 48 bits", () => {
    expect(getTestNumber("01a2a5ec-6763-7d10-a751-db9e918452a3")).toBe(241_474_092_683_939);
  });
});

describe("a test's clock", () => {
  const closesAt = at("16:00:00");

  it("runs while the page is there, and takes an answer a slow line brought late", () => {
    const clock = startClock({ closesAt, minutes: 30, now: at("15:00:00") });

    expect(clock.endsAt).toStrictEqual(at("15:30:00"));

    const later = moveClock({ clock, closesAt, now: at("15:00:20") });

    expect(later.endsAt).toStrictEqual(at("15:30:00"));
    expect(isTimeUp(later, at("15:30:20"))).toBe(false);
    expect(isTimeUp(later, at("15:31:01"))).toBe(true);
  });

  it("waits through a power cut, and never past the moment it closes for everyone", () => {
    const clock = {
      awayMs: 0,
      backMs: 30 * 60_000,
      endsAt: at("15:30:00"),
      seenAt: at("15:10:00"),
    };

    expect(moveClock({ clock, closesAt, now: at("15:21:00") })).toStrictEqual({
      awayMs: 11 * 60_000,
      backMs: 20 * 60_000,
      endsAt: at("15:40:00"),
      seenAt: at("15:21:00"),
    });

    expect(moveClock({ clock, closesAt, now: at("15:55:00") }).endsAt).toStrictEqual(closesAt);
  });

  it("gives back as much as the test lasts in all, however long and often nobody was there", () => {
    const clock = startClock({ closesAt: null, minutes: 30, now: at("08:00:00") });
    const once = moveClock({ clock, closesAt: null, now: at("08:21:00") });

    expect(once.endsAt).toStrictEqual(at("08:50:00"));

    // The rest of the day away: ten minutes were left to give back.
    const { awayMs, endsAt } = moveClock({ clock: once, closesAt: null, now: at("17:00:00") });

    expect(endsAt).toStrictEqual(at("09:00:00"));
    expect(awayMs).toBe(9 * 60 * 60_000);
  });

  it("doesn't start again once it has run out", () => {
    const clock = {
      awayMs: 0,
      backMs: 30 * 60_000,
      endsAt: at("15:30:00"),
      seenAt: at("15:30:10"),
    };

    expect(moveClock({ clock, closesAt, now: at("15:50:00") }).endsAt).toStrictEqual(
      at("15:30:00"),
    );
  });
});

describe("what a class answered", () => {
  const questions = [question("q1"), question("q2")];

  it("finds the question most of them missed, with what they chose instead", () => {
    const answers = [
      answer("ana", "q1", 0),
      answer("bo", "q1", 0),
      answer("cy", "q1", 1),
      answer("ana", "q2", 1),
      answer("bo", "q2", 1),
      answer("cy", "q2", 0),
    ];

    const tallies = questions.map((one) => tallyQuestion(one, answers));
    const missed = findMostMissed({ questions, tallies });

    expect(missed).toMatchObject({ of: 3, questionId: "q2", right: 1 });
    expect(missed?.choices.map(({ count }) => count)).toStrictEqual([1, 2, 0]);
  });

  it("never blames the class for a wrong key, and gives everyone its points", () => {
    const fixed = [question("q1", { everyoneGetsPoints: true }), question("q2")];
    const answers = [{ ...answer("ana", "q2", 0) }];
    const tallies = fixed.map((one) => tallyQuestion(one, answers));

    expect(findMostMissed({ questions: fixed, tallies })).toBeNull();

    expect(
      scoreStudent({
        answers,
        asked: [{ questionId: "q1" }, { questionId: "q2" }],
        questions: fixed,
      }),
    ).toStrictEqual({ got: 2, of: 2, waiting: 0 });
  });

  it("scores a shorter version by its own questions, and leaves out what waits for the teacher", () => {
    const waiting = { points: null, questionId: "q2", verdict: "waiting" as const };

    expect(
      scoreStudent({ answers: [waiting], asked: [{ questionId: "q2" }], questions }),
    ).toStrictEqual({ got: 0, of: 0, waiting: 1 });

    expect(
      scoreStudent({ answers: [answer("ana", "q1", 0)], asked: [{ questionId: "q1" }], questions }),
    ).toStrictEqual({ got: 1, of: 1, waiting: 0 });
  });
});
