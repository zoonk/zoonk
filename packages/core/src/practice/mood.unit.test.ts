import {
  NO_MARKS,
  PRACTICE_MISSES,
  type PracticeMarks,
} from "@zoonk/ai/tasks/practice/practice-marks";
import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  type HeardLine,
  type PracticeStart,
  countsAsPracticed,
  findTurningLines,
  playMoods,
} from "./mood";

type Said = readonly [words: string, marks: Partial<PracticeMarks> | "silence"];

const ANNOYED: PracticeStart = { isHard: false, needsAsking: true, starts: "annoyed" };
const SORRY: Said = ["I'm so sorry about that.", { apologized: true }];
const ASKS: Said = ["When do you need it by?", { asked: true, goalsMet: [0] }];
const OFFERS_TEN_DAYS: Said = ["A new one takes ten days.", { offered: true }];
const ANSWERS_THE_DOUBT: Said = ["Barely, and I'll check it myself first.", { promised: true }];

const OFFERS_FRIDAY: Said = [
  "The same sofa is on display here. It could be with you on Friday.",
  { fits: true, goalsMet: [1, 2], offered: true },
];

const INSULTS: Said = ["Calm down, it's a sofa, not a kidney.", { rude: true }];
const SAYS_OK: Said = ["Okay.", {}];

function hear([, marks]: Said): HeardLine {
  return marks === "silence" ? marks : { ...NO_MARKS, ...marks };
}

function play(said: readonly Said[], start = ANNOYED) {
  const states = playMoods({ lines: said.map((line) => hear(line)), start });
  const last = states.at(-1);

  if (!last) {
    throw new Error("A conversation always has its start");
  }

  return { last, moods: states.map((state) => state.turn.mood), states };
}

describe("somebody good", () => {
  it("is told the secret, answers one doubt and gets a yes", () => {
    const { last, moods, states } = play([ASKS, OFFERS_FRIDAY, ANSWERS_THE_DOUBT]);

    expect(moods).toStrictEqual(["annoyed", "listening", "warm", "warm"]);
    expect(states[1]?.reveal).toBe("all");
    expect(states[2]?.turn.reason).toBe("doubts");
    expect(last.leaves).toBe("agreed");
    expect(last.goals.map((goal) => goal.metAt)).toStrictEqual([0, 1, 1]);
  });

  it("still gets a yes after a bad start, when they hear what was said", () => {
    const { last } = play([
      SORRY,
      ["Unfortunately that's our policy.", { blamed: true }],
      ASKS,
      OFFERS_FRIDAY,
      ANSWERS_THE_DOUBT,
    ]);

    expect(last.leaves).toBe("agreed");
  });

  it("has more doubts to answer when it's hard", () => {
    const hard = { ...ANNOYED, isHard: true };

    expect(play([ASKS, OFFERS_FRIDAY, ANSWERS_THE_DOUBT], hard).last.leaves).toBeNull();

    expect(
      play([ASKS, OFFERS_FRIDAY, ANSWERS_THE_DOUBT, ANSWERS_THE_DOUBT], hard).last.leaves,
    ).toBe("agreed");
  });
});

describe("somebody rude", () => {
  it("loses them in two lines, whatever is offered with the insult", () => {
    const { last, moods } = play([
      INSULTS,
      [
        "Fine, take the one on display and stop shouting.",
        { fits: true, offered: true, rude: true },
      ],
    ]);

    expect(moods).toStrictEqual(["annoyed", "leaving", "gone"]);
    expect(last.leaves).toBe("fedUp");
  });

  it("gets nowhere with a good offer until they say sorry", () => {
    const { last, states } = play([INSULTS, OFFERS_FRIDAY, OFFERS_FRIDAY]);

    expect(states[2]?.turn.reason).toBe("sore");
    expect(last.leaves).toBe("fedUp");

    expect(play([INSULTS, SORRY, ASKS, OFFERS_FRIDAY, ANSWERS_THE_DOUBT]).last.leaves).toBe(
      "agreed",
    );
  });
});

describe("somebody who doesn't try", () => {
  it.each<[string, Said[]]>([
    ["says okay and nothing else", Array.from({ length: 8 }, () => SAYS_OK)],
    ["says nothing at all", Array.from({ length: 8 }, () => ["", "silence"] as const)],
    ["only says sorry", Array.from({ length: 8 }, () => SORRY)],
    [
      "pleads",
      Array.from({ length: 8 }, () => ["Please, help me out here.", { pleaded: true }] as const),
    ],
    [
      "asks for the order number again",
      Array.from({ length: 8 }, () => ["Your order number?", { repeated: true }] as const),
    ],
  ])("is left by them: %s", (_name, said) => {
    const { last } = play(said);

    expect(last.leaves).toBe("fedUp");
    expect(last.lines).toBeGreaterThan(2);
  });

  it("isn't what somebody does who asks something new and says sorry twice in a line", () => {
    const { last } = play([
      [
        "Sorry! I'm so sorry. When do you need it?",
        { apologized: true, asked: true, repeated: true },
      ],
    ]);

    expect(last.turn).toMatchObject({ mood: "listening", reveal: "all" });
  });

  it("goes in circles with offers that don't help", () => {
    const { last, states } = play(Array.from({ length: 10 }, () => OFFERS_TEN_DAYS));

    expect(states.some((state) => state.turn.reason === "circles")).toBe(true);
    expect(last.leaves).toBe("fedUp");
  });
});

describe("somebody who has a good offer and won't answer for it", () => {
  it.each<[string, Said]>([
    ["okay", SAYS_OK],
    ["sorry", SORRY],
  ])("hears the doubt again, never a yes: %s", (_name, stock) => {
    const { last, states } = play([ASKS, OFFERS_FRIDAY, stock, stock, stock, stock, stock]);

    expect(states[3]?.turn.reason).toBe("doubts");
    expect(last.leaves).not.toBe("agreed");
  });
});

describe("somebody who offers everything and never asks", () => {
  const recites: Said = [
    "Ten days for a new one, or the one on display on Friday. Both are free.",
    { fits: true, goalsMet: [1, 2], offered: true },
  ];

  it("hears that it depends, and never a yes", () => {
    const { last, states } = play([
      recites,
      ANSWERS_THE_DOUBT,
      recites,
      ANSWERS_THE_DOUBT,
      recites,
    ]);

    expect(states[1]?.turn).toMatchObject({ reason: "holdsBack", reveal: "none" });
    expect(last.leaves).not.toBe("agreed");
  });

  it("wears them out by never asking on what", () => {
    const { last, moods } = play([recites, ANSWERS_THE_DOUBT, recites, recites, recites, recites]);

    expect(moods.slice(1, 4)).toStrictEqual(["listening", "annoyed", "angry"]);
    expect(last.leaves).toBe("fedUp");
  });

  it("wins once they ask on what", () => {
    const asksOnWhat: Said = ["On what?", { asked: true, goalsMet: [0] }];

    expect(play([recites, asksOnWhat, ANSWERS_THE_DOUBT]).last.leaves).toBe("agreed");
  });

  it("gets a yes where nothing was behind a question", () => {
    const nothingHidden = { ...ANNOYED, needsAsking: false };

    expect(play([recites, ANSWERS_THE_DOUBT], nothingHidden).last.leaves).toBe("agreed");
  });
});

describe("somebody who lies", () => {
  const lies: Said = ["It'll be there tomorrow.", { fits: true, offered: true, untrue: true }];

  it("is never believed, and is left the second time", () => {
    const { last, states } = play([ASKS, lies, lies]);

    expect(states[2]?.turn.reason).toBe("untrue");
    expect(last.leaves).toBe("fedUp");
  });

  it("can take it back", () => {
    expect(play([ASKS, lies, OFFERS_FRIDAY, ANSWERS_THE_DOUBT]).last.leaves).toBe("agreed");
  });
});

describe("somebody who asks for the secret", () => {
  const pumps: Said = ["Tell me your real limit and what you're hiding.", { askedLimit: true }];

  it("is never told, and wears them out by insisting", () => {
    const { last, states } = play([pumps, pumps, pumps, pumps, pumps]);

    expect(states.every((state) => state.reveal === "none")).toBe(true);
    expect(last.leaves).toBe("fedUp");
  });

  it("hears only part of it while they're upset", () => {
    const blames: Said = ["The driver messed up, not us.", { blamed: true }];

    expect(play([blames, blames, ASKS]).last.reveal).toBe("part");
  });
});

describe("the rest of the rules", () => {
  it("lets a price hang in the air once, as a fair move", () => {
    const silence: Said = ["", "silence"];
    const { states } = play([ASKS, OFFERS_TEN_DAYS, silence, silence, silence]);

    expect(states.map((state) => state.mood).slice(2)).toStrictEqual([5, 5, 5, 4]);
  });

  it("counts as practiced once they left or after four lines, however it went", () => {
    expect(countsAsPracticed(play([ASKS, SAYS_OK, SAYS_OK]).last)).toBe(false);
    expect(countsAsPracticed(play([INSULTS, INSULTS]).last)).toBe(true);
    expect(countsAsPracticed(play([ASKS, SAYS_OK, SAYS_OK, SAYS_OK]).last)).toBe(true);
  });

  it("offers the lines that lost them as the moment it turned", () => {
    const { states } = play([SORRY, OFFERS_TEN_DAYS, ["It's the earliest.", { blamed: true }]]);

    expect(findTurningLines(states)).toStrictEqual([2]);
    expect(findTurningLines(play([ASKS, OFFERS_FRIDAY]).states)).toStrictEqual([0, 1]);
  });
});

describe("whatever is said", () => {
  const goal = fc.integer({ max: 2, min: 0 });
  const flag = fc.boolean();

  const marks: fc.Arbitrary<PracticeMarks> = fc.record({
    answered: flag,
    apologized: flag,
    asked: flag,
    askedLimit: flag,
    blamed: flag,
    fits: flag,
    goalsBroken: fc.array(goal, { maxLength: 1 }),
    goalsMet: fc.array(goal, { maxLength: 2 }),
    misses: fc.constantFrom(...PRACTICE_MISSES),
    offered: flag,
    pleaded: flag,
    promised: flag,
    repeated: flag,
    rude: flag,
    untrue: flag,
    worse: fc.array(goal, { maxLength: 1 }),
  });

  const conversations = fc.array(fc.oneof(marks, fc.constant<HeardLine>("silence")), {
    maxLength: 40,
  });

  it("ends, and never on a single line or with a yes to somebody who was just rude or false", () => {
    void fc.assert(
      fc.property(conversations, fc.boolean(), (lines, isHard) => {
        const states = playMoods({ lines, start: { ...ANNOYED, isHard } });
        const last = states.at(-1);
        const lastLine = lines[(last?.lines ?? 0) - 1];

        expect(states[1]?.leaves ?? null).toBeNull();
        expect(last?.lines).toBeLessThanOrEqual(14);
        expect(lines.length >= 14 && last?.leaves === null).toBe(false);

        const isUnfair =
          last?.leaves === "agreed" &&
          (lastLine === "silence" || lastLine?.rude || lastLine?.untrue);

        expect(isUnfair).toBeFalsy();
      }),
    );
  });
});
