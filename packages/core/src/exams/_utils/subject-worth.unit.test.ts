import { describe, expect, it } from "vitest";
import { blueprintStructure, subject } from "../../library/exams/_test-utils/exam-structure";
import { NO_EXAM_PICKS, toChosenStructure } from "../choices/exam-choices";
import { listSubjectWorth } from "./subject-worth";

function readWorth(logic: number | null) {
  const structure = blueprintStructure({
    subjects: [
      subject("Portuguese", { questions: 16 }),
      subject("Law", { questions: 30 }),
      subject("Logic", { questions: logic }),
      subject("Essay"),
    ],
  });

  return listSubjectWorth(structure).map(({ name }) => name);
}

describe(listSubjectWorth, () => {
  it("lists what counts most first, and nothing when one subject's weight isn't known", () => {
    expect(readWorth(7)).toStrictEqual(["Law", "Portuguese", "Logic"]);
    expect(readWorth(null)).toStrictEqual([]);
  });

  it("lists a choice of two modules once while it's open, and each module once it's picked", () => {
    const structure = blueprintStructure({
      choiceGroups: [{ name: "Modules", take: 2 }],
      subjects: [
        subject("Math", { questions: 30 }),
        subject("Law", { choiceGroup: "Modules", questions: 24 }),
        subject("Physics", { choiceGroup: "Modules", questions: 24 }),
        subject("History", { choiceGroup: "Modules", questions: 24 }),
      ],
    });

    const picks = {
      ...NO_EXAM_PICKS,
      examChoices: [{ group: "Modules", subjects: ["Law", "History"] }],
    };

    const toRows = (read: typeof structure) =>
      listSubjectWorth(read).map(({ name, questions }) => [name, questions]);

    expect(toRows(structure)).toStrictEqual([
      ["Modules", 48],
      ["Math", 30],
    ]);

    expect(toRows(toChosenStructure({ picks, structure }))).toStrictEqual([
      ["Math", 30],
      ["Law", 24],
      ["History", 24],
    ]);
  });
});
