import { describe, expect, it } from "vitest";
import { type QuestionFormat } from "./extract-question-formats";
import { mergeRepeatedFormats } from "./repeated-formats";

const PAPER = "Экзаменационная работа";

const NUMBER =
  "В заданиях 1–4, 7, 8, 11–13 и 16 ответом является целое число или конечная десятичная дробь.";

const PICKS =
  "В заданиях на множественный выбор 5, 9, 14 и 18 предполагается два или три верных ответа.";

const DIGITS =
  "Ответом к заданиям 5, 6, 9, 10, 14, 15, 17, 18 и 20 является последовательность цифр.";

function format(fields: Partial<QuestionFormat> & Pick<QuestionFormat, "kind" | "passage">) {
  return {
    count: null,
    countPassage: null,
    description: "",
    document: 1,
    entry: null,
    markingPassage: null,
    options: null,
    partialCredit: null,
    sections: [],
    select: null,
    ...fields,
  } satisfies QuestionFormat;
}

describe(mergeRepeatedFormats, () => {
  it("keeps one entry for a format listed for every part and again for its own", () => {
    const numeric = format({
      entry: { kind: "number", places: null },
      kind: "numeric",
      passage: NUMBER,
    });

    const picks = format({ kind: "multipleChoice", passage: PICKS, select: "all" });
    const digits = format({ kind: "shortAnswer", passage: DIGITS });

    const formats = mergeRepeatedFormats([
      numeric,
      picks,
      digits,
      { ...numeric, sections: [PAPER] },
      { ...picks, sections: [PAPER], select: null },
    ]);

    expect(formats).toStrictEqual([
      { ...numeric, sections: [PAPER] },
      { ...picks, sections: [PAPER] },
      digits,
    ]);
  });

  it("keeps a count the scoped copy left out", () => {
    const count = { per: "exam", unit: "questions", value: 4 } as const;
    const picks = format({ count, countPassage: PICKS, kind: "multipleChoice", passage: PICKS });

    expect(
      mergeRepeatedFormats([
        picks,
        { ...picks, count: null, countPassage: null, sections: [PAPER] },
      ]),
    ).toStrictEqual([{ ...picks, sections: [PAPER] }]);
  });

  it("keeps formats a passage states apart", () => {
    const shared = "O julgamento de cada item será CERTO ou ERRADO.";
    const trueFalse = format({ kind: "trueFalse", passage: shared });

    const four = format({
      kind: "multipleChoice",
      options: 4,
      passage: "Questions have 4 or 5 options.",
    });

    const formats = [
      { ...trueFalse, sections: ["Conhecimentos básicos (P1)"] },
      { ...trueFalse, sections: ["Conhecimentos específicos (P2)"] },
      four,
      { ...four, options: 5 },
      { ...four, kind: "other" as const },
      { ...four, document: 2 },
    ];

    expect(mergeRepeatedFormats(formats)).toStrictEqual(formats);
  });

  it("keeps two formats of one kind that one sentence states for the same parts", () => {
    const passage =
      "Questions 1–8 have one correct answer; in questions 9–10 choose all that apply.";

    const exam = { per: "exam", unit: "questions" } as const;
    const single = format({ count: { ...exam, value: 8 }, kind: "multipleChoice", passage });
    const several = { ...single, count: { ...exam, value: 2 }, select: "all" as const };
    const labels = format({ description: "Label the diagram", kind: "shortAnswer", passage });
    const blanks = { ...labels, description: "Fill in the blanks" };
    const formats = [single, several, labels, blanks];

    expect(mergeRepeatedFormats(formats)).toStrictEqual(formats);
    expect(mergeRepeatedFormats([several, single])).toStrictEqual([several, single]);
  });

  it("keeps a format for every part that a scoped one picks more answers than", () => {
    const passage =
      "All sections contain single-answer questions; Section B also asks for every correct answer.";

    const single = format({ kind: "multipleChoice", passage });
    const formats = [single, { ...single, sections: ["Section B"], select: "all" as const }];

    expect(mergeRepeatedFormats(formats)).toStrictEqual(formats);
  });

  it("keeps a format for every part that a scoped one marks differently", () => {
    const all = format({ kind: "multipleChoice", passage: PICKS, select: "all" });
    const strict = { ...all, partialCredit: "allOrNothing" as const };
    const formats = [strict, { ...all, partialCredit: "plusMinus" as const, sections: [PAPER] }];

    expect(mergeRepeatedFormats(formats)).toStrictEqual(formats);
  });

  it("keeps a format for every part that asks something else than a scoped one", () => {
    const passage =
      "All sections include table completion; Section B also includes diagram labelling.";

    const table = format({ description: "Complete the table", kind: "shortAnswer", passage });
    const diagram = { ...table, description: "Label the diagram", sections: ["Section B"] };

    expect(mergeRepeatedFormats([table, diagram])).toStrictEqual([table, diagram]);
  });

  it("merges a repeat that words the same task differently", () => {
    const digits = format({
      description: "Ответ — последовательность цифр",
      kind: "shortAnswer",
      passage: DIGITS,
    });

    const scoped = {
      ...digits,
      description: "Записать последовательность цифр",
      sections: [PAPER],
    };

    expect(mergeRepeatedFormats([digits, scoped])).toStrictEqual([scoped]);
  });

  it("keeps one entry for a format listed twice for the same parts", () => {
    const picks = format({ kind: "multipleChoice", passage: PICKS, sections: [PAPER] });

    expect(mergeRepeatedFormats([picks, { ...picks }])).toStrictEqual([picks]);
  });
});
