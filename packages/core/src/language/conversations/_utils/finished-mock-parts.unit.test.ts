import { SPEAKING_MOCK_CLOSING } from "@zoonk/ai/tasks/language/exam-speaking-exams";
import { describe, expect, it } from "vitest";
import { findFinishedMockParts } from "./finished-mock-parts";

const REPEAT = {
  label: "Listen and Repeat",
  lines: [
    "Welcome to the science building.",
    "Please leave your bags beside the door.",
    "If you need a book, ask the staff member who usually sits beside the front desk.",
  ],
};

const INTERVIEW = {
  label: "Take an Interview",
  lines: [
    "I'm a researcher studying how students use the library. How often do you visit one?",
    "In the future, how do you think students will use libraries differently?",
  ],
};

const parts = [REPEAT, INTERVIEW];

function examiner(text: string) {
  return { speaker: "character" as const, text };
}

function candidate(text: string) {
  return { speaker: "learner" as const, text };
}

const REPEATING = [
  examiner(`Hello, I'm Sarah. Listen to each sentence and repeat it. ${REPEAT.lines[0]}`),
  candidate("Welcome in the science building."),
  examiner("Please leave your bags beside the door."),
  candidate("Mm."),
  examiner("Each sentence is heard only once."),
  candidate("Please leave your bag in the door."),
  examiner("If you need a book, ask the staff member who usually sits beside the front desk."),
];

const INTERVIEWED = [
  ...REPEATING,
  candidate("If you need a book, ask the staff who sits in the front desk."),
  examiner(
    "Thank you. I am a researcher studying how students use the library. How often do you visit one?",
  ),
  candidate("I go two times for week."),
  examiner("Thank you. In the future, how do you think students will use libraries differently?"),
];

function find(turns: typeof REPEATING, ended = false) {
  return findFinishedMockParts({ ended, parts, turns });
}

describe(findFinishedMockParts, () => {
  it("finishes a part once the examiner begins the next, slips and short sounds included", () => {
    expect(find(REPEATING)).toStrictEqual({ closed: false, finished: [] });

    expect(find(INTERVIEWED.slice(0, 9))).toStrictEqual({
      closed: false,
      finished: [REPEAT.label],
    });
  });

  it("finishes the last part only once the examiner closes the test after its last answer", () => {
    const thinking = [...INTERVIEWED, candidate("Hmm, let me think."), examiner("Take your time.")];
    const answered = [...thinking, candidate("I think they will read on phones.")];

    expect(find(thinking).finished).toStrictEqual([REPEAT.label]);

    expect(find([...answered, examiner(SPEAKING_MOCK_CLOSING)])).toStrictEqual({
      closed: true,
      finished: [REPEAT.label, INTERVIEW.label],
    });

    expect(find([...INTERVIEWED, examiner(SPEAKING_MOCK_CLOSING)]).finished).toStrictEqual([
      REPEAT.label,
    ]);
  });

  it("hears a line a short sound split in two, and no closing before the last part", () => {
    const split = [
      ...INTERVIEWED.slice(0, -1),
      examiner("Thank you. In the future, how do you think"),
      candidate("Mm."),
      examiner("students will use libraries differently?"),
      candidate("On their phones."),
      examiner(SPEAKING_MOCK_CLOSING),
    ];

    expect(find(split).finished).toStrictEqual([REPEAT.label, INTERVIEW.label]);

    expect(
      find([...REPEATING, candidate("Mm."), examiner("Thank you. That's the end of Part 1.")]),
    ).toStrictEqual({ closed: false, finished: [] });
  });

  it("finishes a part whose last answer ended the call, and no part left halfway", () => {
    expect(find([...INTERVIEWED, candidate("On their phones.")], true).finished).toStrictEqual([
      REPEAT.label,
      INTERVIEW.label,
    ]);

    expect(find(INTERVIEWED, true).finished).toStrictEqual([REPEAT.label]);
    expect(find(REPEATING.slice(0, 6), true).finished).toStrictEqual([]);
  });
});
