import { describe, expect, it } from "vitest";
import { cacdStructure } from "../../library/exams/_test-utils/cacd-structure";
import { type ExamStructure } from "../../library/exams/blueprint-contract";
import { NO_EXAM_PICKS, toChosenStructure } from "../choices/exam-choices";
import { withMockWritingAvailability } from "./_utils/mock-writing-choices";
import { listMockOptions } from "./mock-options";
import { listLeftOutChoices, listUnpickedChoices } from "./mock-unpicked";

const citation = { passage: "", sourceId: "notice" };
const LANGUAGES = "Linguagens, Códigos e suas Tecnologias";
const FOREIGN = "Língua Estrangeira";

function subject(name: string, questions: number, extra: object = {}) {
  return { citation, name, questions, topics: [], weight: null, ...extra };
}

const ENEM: ExamStructure = {
  formats: [],
  mock: {
    adaptive: false,
    citations: [],
    order: null,
    scoring: { description: "", method: "itemResponseTheory" },
    sections: [
      { day: 1, kind: "objective", minutes: 330, name: LANGUAGES, questions: 45 },
      {
        day: 2,
        kind: "objective",
        minutes: 300,
        name: "Matemática e suas Tecnologias",
        questions: 45,
      },
    ],
    timeLimitMinutes: null,
    totalQuestions: 90,
  },
  rules: [],
  subjects: [
    subject(LANGUAGES, 45),
    subject("Língua Inglesa", 5, { choiceGroup: FOREIGN, partOf: LANGUAGES }),
    subject("Língua Espanhola", 5, { choiceGroup: FOREIGN, partOf: LANGUAGES }),
    subject("Matemática e suas Tecnologias", 45),
  ],
};

describe(listLeftOutChoices, () => {
  const unpicked = [
    { days: [1], name: FOREIGN },
    { days: [], name: "Conhecimentos específicos (P3)" },
  ];

  it("leaves a choice out of its own day only, and one of unknown day out of every day", () => {
    expect(listLeftOutChoices({ day: 1, kind: "full", unpicked })).toStrictEqual([
      FOREIGN,
      "Conhecimentos específicos (P3)",
    ]);

    expect(listLeftOutChoices({ day: 2, kind: "half", unpicked })).toStrictEqual([
      "Conhecimentos específicos (P3)",
    ]);
  });
});

describe("day mocks of an exam with an unpicked choice", () => {
  it("say only the choice's own day leaves it out", () => {
    const options = listMockOptions({
      goalAreas: [LANGUAGES, "Matemática e suas Tecnologias"],
      structure: ENEM,
      unpicked: listUnpickedChoices({
        picks: { examChoices: [], examSubjects: [] },
        structure: ENEM,
      }),
    });

    const fullDays = options.flatMap((option) =>
      option.kind === "full"
        ? [[option.day, option.leftOut.filter((part) => part.part === "choice")]]
        : [],
    );

    expect(fullDays).toStrictEqual([
      [1, [{ name: FOREIGN, part: "choice" }]],
      [2, []],
    ]);
  });

  it("keeps only the last CACD day waiting for a language and names the selected test", () => {
    const structure = cacdStructure();
    const language = "Idioma adicional";
    const spanish = "Língua Espanhola";

    function days(picks: typeof NO_EXAM_PICKS) {
      return listMockOptions({
        goalAreas: structure.subjects.map(({ name }) => name),
        structure: toChosenStructure({ includePendingWriting: true, picks, structure }),
        unpicked: listUnpickedChoices({ picks, structure }),
      })
        .filter(({ kind }) => kind !== "area")
        .map((option) => withMockWritingAvailability({ option, picks, structure }));
    }

    const pending = days(NO_EXAM_PICKS);

    expect(pending.map(({ day, kind }) => [day, kind])).toStrictEqual(
      [1, 2, 3, 4, 5].map((day) => [day, "full"]),
    );

    expect(pending.flatMap(({ leftOut }) => leftOut)).toStrictEqual([]);

    expect(pending.filter(({ availability }) => availability).map(({ day }) => day)).toStrictEqual([
      5,
    ]);

    expect(pending[1]).toMatchObject({
      minutes: 600,
      sections: [{ questions: null }, { questions: null }],
      written: ["Língua Portuguesa", "Língua Inglesa"],
    });

    const chosen = days({
      examChoices: [{ group: language, subjects: [spanish] }],
      examSubjects: [],
    });

    expect(chosen[4]?.written).toStrictEqual(["Direito", spanish]);
    expect(chosen[4]?.availability).toBeUndefined();
  });
});
