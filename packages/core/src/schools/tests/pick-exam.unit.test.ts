import { describe, expect, it } from "vitest";
import { satStructure } from "../../exams/mocks/_test-utils/sat-structure";
import { type SharedExam } from "../../exams/papers/shared-exam";
import { findSubjectPaper, pickSubjectPaper } from "../../exams/papers/subject-paper";
import { readSaeb } from "../curricula/sources/saeb";
import { pickInTurns, pickListed } from "./pick-exam";

const NOBODY = new Set<string>();
const citation = { passage: "", sourceId: "notice" };

/** ENEM as its notice has it: two days of 90 questions, five choices, and each area with 45. */
const ENEM: SharedExam["structure"] = {
  formats: [{ citation, description: "", kind: "multipleChoice", options: 5 }],
  mock: {
    adaptive: false,
    citations: [],
    order: null,
    scoring: { description: "", method: "itemResponseTheory" },
    sections: [
      {
        day: 1,
        kind: "objective",
        minutes: 330,
        name: "Linguagens e Ciências Humanas",
        questions: 90,
      },
      {
        day: 2,
        kind: "objective",
        minutes: 300,
        name: "Ciências da Natureza e Matemática",
        questions: 90,
      },
    ],
    timeLimitMinutes: null,
    totalQuestions: 180,
  },
  rules: [],
  subjects: ["Linguagens", "Ciências Humanas", "Ciências da Natureza", "Matemática"].map(
    (name) => ({ citation, name, questions: 45, topics: [], weight: null }),
  ),
};

function makeItems({
  choices,
  count,
  skillId,
}: {
  choices: number;
  count: number;
  skillId: string;
}) {
  return Array.from({ length: count }, (_, index) => ({
    content: choices > 0 ? { options: Array.from({ length: choices }), select: 1 } : {},
    difficulty: index % 3,
    format: choices > 0 ? ("multipleChoice" as const) : ("numeric" as const),
    id: `${skillId}-${choices}-${index}`,
    skillId,
  }));
}

function draft({
  candidates,
  part,
  structure,
}: {
  candidates: ReturnType<typeof makeItems>;
  part: string;
  structure: SharedExam["structure"];
}) {
  const skillIds = [...new Set(candidates.map(({ skillId }) => skillId))];

  const exam: SharedExam = {
    examBlueprintId: "exam",
    skills: skillIds.map((skillId) => ({ skillId, subject: part, topics: [skillId] })),
    structure,
  };

  const paper = findSubjectPaper({ exam, part });

  return (
    paper && {
      itemIds: pickSubjectPaper({
        candidates: pickInTurns({
          askedItemIds: NOBODY,
          candidates,
          groups: skillIds.map((id) => [id]),
        }),
        exam,
        option: paper.option,
      }),
      minutes: paper.option.minutes,
      questions: paper.option.questions,
    }
  );
}

describe("a test shaped like an official exam", () => {
  it("has the real one's questions, choices and minutes for its subject", () => {
    const math = draft({
      candidates: ["numbers", "geometry", "algebra"].flatMap((skillId) => [
        ...makeItems({ choices: 4, count: 30, skillId }),
        ...makeItems({ choices: 5, count: 30, skillId }),
      ]),
      part: "Matemática",
      structure: ENEM,
    });

    // 45 of a day's 90 questions, in half of its 300 minutes.
    expect(math).toMatchObject({ minutes: 150, questions: 45 });
    expect(math?.itemIds).toHaveLength(45);
    expect(math?.itemIds.every((id) => id.includes("-5-"))).toBe(true);

    // The SAT's math: two modules of 22 in 35 minutes, a quarter of them a number to write.
    const sat = draft({
      candidates: ["algebra", "geometry"].flatMap((skillId) => [
        ...makeItems({ choices: 4, count: 40, skillId }),
        ...makeItems({ choices: 0, count: 40, skillId }),
      ]),
      part: "Math",
      structure: satStructure(),
    });

    expect(sat).toMatchObject({ minutes: 70, questions: 44 });
    expect(sat?.itemIds.filter((id) => id.includes("-4-"))).toHaveLength(33);
    expect(sat?.itemIds.filter((id) => id.includes("-0-"))).toHaveLength(11);
  });

  it("asks what there is of a short bank, in as many topics as it can", () => {
    const few = draft({
      candidates: [
        ...makeItems({ choices: 5, count: 28, skillId: "numbers" }),
        ...makeItems({ choices: 5, count: 2, skillId: "geometry" }),
      ],
      part: "Matemática",
      structure: ENEM,
    });

    expect(few).toMatchObject({ questions: 45 });
    expect(few?.itemIds).toHaveLength(30);
  });

  it("goes through each topic of an exam's own list, and asks no question twice", () => {
    // Four codes about space and one about data: five questions are four and one.
    const asks = [
      { id: "D1", skillIds: ["maps"], topic: "space" },
      { id: "D2", skillIds: ["solids"], topic: "space" },
      { id: "D3", skillIds: ["solids", "maps"], topic: "space" },
      { id: "D4", skillIds: [], topic: "space" },
      { id: "D5", skillIds: ["charts"], topic: "data" },
    ];

    const candidates = ["maps", "solids", "charts"].flatMap((skillId) =>
      makeItems({ choices: 4, count: 4, skillId }),
    );

    const picked = pickListed({ askedItemIds: NOBODY, asks, candidates, questions: 5 });

    expect(new Set(picked).size).toBe(5);
    expect(picked.filter((id) => id.startsWith("charts"))).toHaveLength(1);

    // With nothing on space, data fills it as far as it goes.
    const charts = candidates.filter(({ skillId }) => skillId === "charts");

    expect(
      pickListed({ askedItemIds: NOBODY, asks, candidates: charts, questions: 5 }),
    ).toHaveLength(4);
  });
});

describe("Saeb's list", () => {
  it("ties every code to ones the curriculum has, of that grade or before", async () => {
    const { default: curricula } = await import("../curricula/generated/bncc.json");
    const codes = new Map(curricula.flatMap(({ items }) => items).map((item) => [item.id, item]));

    const { items } = readSaeb();
    const asks = items.filter(({ code }) => code !== null);

    const count = (grade: string, subject: string) =>
      asks.filter(({ grades, subjects }) => grades.includes(grade) && subjects.includes(subject))
        .length;

    // As Inep prints them: 15, 28, 21, 37, 21 and 35.
    expect(
      ["5", "9", "EM3"].map((grade) => [count(grade, "portuguese"), count(grade, "math")]),
    ).toStrictEqual([
      [15, 28],
      [21, 37],
      [21, 35],
    ]);

    const wrong = asks.flatMap(({ covers = [], grades: [grade = ""], id, subjects }) =>
      covers
        .filter((code) => {
          const item = codes.get(code);

          const isLater =
            grade !== "EM3" && !item?.grades.some((one) => Number(one) <= Number(grade));

          return (
            !item?.teachable || !item.subjects.some((one) => subjects.includes(one)) || isLater
          );
        })
        .map((code) => `${id} ${code}`),
    );

    expect(wrong).toStrictEqual([]);

    // The BNCC has no code on the equation of a circle.
    expect(asks.filter(({ covers = [] }) => covers.length === 0).map(({ id }) => id)).toStrictEqual(
      ["saeb-2001:math:EM3:D10"],
    );
  });
});
