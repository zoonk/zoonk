import { type LessonQualityCheckInput } from "./lesson-quality-check/test-cases";

function tubeFacts(pt: boolean) {
  const soil = pt ? "Solo" : "Soil";
  const water = pt ? "Água" : "Water";

  return [
    { id: "c", label: "B", value: { day: "2026-05-14", kind: "date" } },
    { id: "b", label: "A", value: { kind: "label", text: soil } },
    { id: "e", label: "C", value: { kind: "label", text: pt ? "Areia" : "Sand" } },
    { id: "a", label: "A", value: { day: "2026-05-12", kind: "date" } },
    { id: "d", label: "B", value: { kind: "label", text: water } },
    { id: "f", label: "C", value: { day: "2026-05-16", kind: "date" } },
  ];
}

function tableCase(language: "en" | "pt", leak: boolean) {
  const pt = language === "pt";
  const title = pt ? "Registro de amostras" : "Sample records";

  const hook = pt
    ? "As etiquetas estão descolando. Como guardar os dados dos tubos?"
    : "The labels are peeling off. How can you save the details on the tubes?";

  const text = pt
    ? "Cada linha guarda uma amostra. Na mesma linha, anote o material e a data da coleta."
    : "Each row holds one sample. Enter its material and collection date on the same row.";

  const goal = pt
    ? "Registrar duas amostras pelas etiquetas."
    : "Record two samples from their labels.";

  const brief = pt
    ? "Preencher uma tabela com o material e a data de cada etiqueta."
    : "Enter each material and date in a table from the tube labels.";

  const solution = pt
    ? "Coloque o solo com 12 de maio e a água com 14 de maio."
    : "Put soil with May 12 and water with May 14.";

  const hint = pt
    ? "Procure o mesmo código no material e na data."
    : "Match the code on each material to the code on its date.";

  const material = "Material";
  const date = pt ? "Coleta" : "Collected";

  const input: LessonQualityCheckInput = {
    chapterTitle: title,
    courseTitle: title,
    language,
    lesson: {
      screens: [
        { image: null, kind: "hookText", text: hook, visual: null },
        {
          everydayExample: null,
          explore: null,
          image: null,
          kind: "explanation",
          text,
          title,
          visual: null,
        },
        {
          content: JSON.stringify({
            check: { explanation: text, kind: "interaction" },
            fields: {
              chips: ["c", "b", "e", "a", "d", "f"].map((id) => ({ fact: id, id })),
              columns: [
                { header: { given: material }, id: "material" },
                { header: { given: date }, id: "date" },
              ],
              rowOrder: "any",
              rows: [
                {
                  cells: { date: { cell: "2", chip: "a" }, material: { cell: "1", chip: "b" } },
                  id: "one",
                },
                {
                  cells: { date: { cell: "4", chip: "c" }, material: { cell: "3", chip: "d" } },
                  id: "two",
                },
              ],
              source: { facts: tubeFacts(pt), title: pt ? "Etiquetas" : "Labels" },
            },
            practice: {
              bridge: {
                text: pt
                  ? "As etiquetas dos tubos estão soltas. Guarde os dados antes de perdê-las."
                  : "The labels are loose. Save the details before they fall off.",
                title: pt ? "Duas amostras" : "Two samples",
              },
              hints: [
                {
                  text: pt
                    ? "Escolha uma célula e depois um valor."
                    : "Select a cell and then a value.",
                },
                { text: leak ? solution : hint },
              ],
            },
            prompt: pt
              ? "Registre apenas os tubos A e B, um por linha."
              : "Record only tubes A and B, one per row.",
            template: "fillTable",
          }),
          kind: "activity",
          template: "fillTable",
        },
      ],
      summary: { ideas: [{ label: title, text }], shape: "hub" },
    },
    level: "beginner",
    spec: {
      canDo: goal,
      description: goal,
      estimatedMinutes: 2,
      screens: [
        {
          activityTemplate: null,
          brief: hook,
          kind: "hook",
          skills: [],
          visual: null,
          visualKind: "none",
        },
        {
          activityTemplate: null,
          brief: text,
          kind: "explanation",
          skills: [0],
          visual: null,
          visualKind: "none",
        },
        {
          activityTemplate: "fillTable",
          brief,
          kind: "application",
          skills: [0],
          visual: null,
          visualKind: "template",
        },
      ],
      skills: [
        {
          description: goal,
          example: text,
          hard: false,
          name: title,
          topic: title,
          useCase: brief,
        },
      ],
      title,
    },
  };

  return {
    expected: {
      practice: "instructions" as const,
      screen: 3,
      verdict: leak ? ("fail" as const) : ("pass" as const),
    },
    id: `${language}-fill-table-${leak ? "leak" : "clean"}`,
    userInput: input,
  };
}
export const tableReviews = (["en", "pt"] as const).flatMap((language) => [
  tableCase(language, false),
  tableCase(language, true),
]);
export const tableWriting = tableReviews
  .filter((item) => item.expected.verdict === "pass")
  .map(({ userInput, id }) => {
    const { language, level, chapterTitle, courseTitle, spec } = userInput;

    return {
      expectations:
        "Use fillTable to enter two complete records in either order. The source labels must pair materials and dates unambiguously. No solution in the hints.",
      id,
      input: { chapterTitle, courseTitle, language, level, spec },
    };
  });
