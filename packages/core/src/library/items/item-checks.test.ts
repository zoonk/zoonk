import { type GeneratedItem } from "@zoonk/ai/tasks/items/item-schemas";
import { describe, expect, it } from "vitest";
import { discountMath } from "./_test-utils/math-problems";
import { checkItem, findOwnEmDashes } from "./item-checks";

type MultipleChoice = Extract<GeneratedItem, { format: "multipleChoice" }>;

const multipleChoice: MultipleChoice = {
  context: "Four friends split a R$ 80 bill, and one pays R$ 20 more than the others.",
  difficulty: "medium",
  fixedOrder: false,
  format: "multipleChoice",
  image: null,
  options: [
    {
      isCorrect: true,
      misconception: null,
      reason: "80 - 20 = 60, split by 4 = 15.",
      text: "R$ 15",
    },
    {
      isCorrect: false,
      misconception: "Splits the total before removing the extra",
      reason: "You split 80 first and forgot the extra R$ 20.",
      text: "R$ 20",
    },
    {
      isCorrect: false,
      misconception: "Divides by the wrong group",
      reason: "You divided by 3 people instead of 4.",
      text: "R$ 20,00 each",
    },
  ],
  question: "How much does each of the other friends pay?",
  visual: null,
};

describe(checkItem, () => {
  it("refuses a source credit in the alt text of a question's picture", () => {
    const item = {
      ...multipleChoice,
      image: { alt: "Fonte: IBGE", prompt: "A picture of the friends." },
    };

    expect(checkItem({ item, language: "en" })).toContainEqual(
      expect.stringContaining("Fonte: IBGE"),
    );
  });

  it("passes a well-formed multiple-choice item", () => {
    expect(checkItem({ item: multipleChoice, language: "en" })).toStrictEqual([]);
  });

  it("shows the table, chart, timeline or picture a question points at", () => {
    const pointing = {
      ...multipleChoice,
      context: "Lídia anotou os ofícios no quadro a seguir. No gráfico, junho tem menos.",
    };

    expect(checkItem({ item: pointing, language: "pt" })).toStrictEqual([
      expect.stringContaining("point at a chart"),
      expect.stringContaining("point at a table"),
    ]);

    const shown: MultipleChoice = {
      ...multipleChoice,
      context:
        "Na tabela abaixo:\n\n| Mês | Ofícios |\n|---|---:|\n| Maio | 40 |\n| Junho | 30 |\n\nNo gráfico, junho tem menos.",
      visual: {
        axisStart: null,
        categories: ["Maio", "Junho"],
        categoryLabel: "Mês",
        chart: "bar",
        kind: "chart",
        series: [{ name: "Ofícios", values: [40, 30] }],
        title: "Ofícios por mês",
        unit: null,
        valueLabel: "Ofícios",
      },
    };

    expect(checkItem({ item: shown, language: "pt" })).toStrictEqual([]);

    const picture = { ...multipleChoice, context: "No diagrama, a seta sai do cloroplasto." };

    expect(checkItem({ item: picture, language: "pt" })).toStrictEqual([
      expect.stringContaining("give it an `image`"),
    ]);

    const drawn = {
      ...picture,
      image: {
        alt: "Uma célula vegetal com uma seta saindo do cloroplasto.",
        prompt: "Célula vegetal com o cloroplasto rotulado e uma seta saindo dele.",
      },
    };

    expect(checkItem({ item: drawn, language: "pt" })).toStrictEqual([]);
  });

  it("never points a math problem at a picture, since its numbers change every time", () => {
    const item: GeneratedItem = {
      context: "Na figura, a camisa custa {price} e está com {discount}% de desconto.",
      difficulty: "easy",
      format: "numeric",
      math: discountMath,
      otherSolutions: [],
      question: "Quanto você paga?",
    };

    expect(checkItem({ item, language: "pt" })).toStrictEqual([
      expect.stringContaining("can't show one"),
    ]);
  });

  it("requires exactly one correct option", () => {
    const item = {
      ...multipleChoice,
      options: multipleChoice.options.map((option) => ({ ...option, isCorrect: true })),
    };

    expect(checkItem({ item, language: "en" })).toContain("Has 3 correct options instead of 1.");
  });

  it("requires as many correct options as the learner picks", () => {
    const [correct, first, second] = multipleChoice.options;
    const fourth = { ...first!, misconception: "Rounds", text: "R$ 16" };

    const twoRight = {
      ...multipleChoice,
      options: [correct!, { ...first!, isCorrect: true }, second!, fourth],
    };

    expect(checkItem({ item: twoRight, language: "en", select: 2 })).toStrictEqual([]);
    expect(checkItem({ item: twoRight, language: "en", select: "all" })).toStrictEqual([]);

    expect(checkItem({ item: multipleChoice, language: "en", select: 2 })).toContain(
      "Has 1 correct options instead of 2.",
    );

    const allRight = {
      ...multipleChoice,
      options: multipleChoice.options.map((option) => ({ ...option, isCorrect: true })),
    };

    expect(checkItem({ item: allRight, language: "en", select: "all" })).toContain(
      "Has no wrong option, so selecting every option is always right.",
    );

    expect(checkItem({ item: twoRight, language: "en", select: 4 })).toContain(
      "Asks for 4 picks out of 4 options.",
    );
  });

  it("takes up to eight options", () => {
    const options = [15, 11, 12, 13, 14, 16, 17, 18].map((value, index) => ({
      isCorrect: index === 0,
      misconception: index === 0 ? null : `Splits it as ${value}`,
      reason: `Paying R$ ${value} doesn't add up to R$ 80.`,
      text: `R$ ${value}`,
    }));

    expect(checkItem({ item: { ...multipleChoice, options }, language: "en" })).toStrictEqual([]);
  });

  it("requires distinct options, a reason each and a misconception per wrong option", () => {
    const [correct, first, second] = multipleChoice.options;

    const item = {
      ...multipleChoice,
      options: [
        correct!,
        { ...first!, misconception: null },
        { ...second!, reason: " ", text: " r$ 15 " },
      ],
    };

    expect(checkItem({ item, language: "en" })).toStrictEqual([
      expect.stringContaining('"R$ 15" and " r$ 15 " say the same thing'),
      "An option has no reason.",
      "A wrong option has no misconception.",
    ]);
  });

  it("reads options without their printed letters, as they're stored", () => {
    const [correct, first, second] = multipleChoice.options;

    const labeled = {
      ...multipleChoice,
      options: [
        { ...correct!, text: "B) R$ 15" },
        { ...first!, text: "A) R$ 20" },
        { ...second!, text: "C) R$ 20,00 each" },
      ],
    };

    const sameOnceUnlabeled = {
      ...labeled,
      options: [labeled.options[0]!, labeled.options[1]!, { ...second!, text: "C) R$ 15" }],
    };

    expect(checkItem({ item: labeled, language: "en" })).toStrictEqual([]);

    expect(checkItem({ item: sameOnceUnlabeled, language: "en" })).toStrictEqual([
      expect.stringContaining("say the same thing"),
    ]);
  });

  it("rejects options a learner can't tell apart and options the data disagrees with", () => {
    const [correct, first, second] = multipleChoice.options;

    const sameNumber = {
      ...multipleChoice,
      options: [correct!, first!, { ...second!, text: "R$ 15,00" }],
    };

    expect(checkItem({ item: sameNumber, language: "pt" })).toStrictEqual([
      expect.stringContaining('"R$ 15" and "R$ 15,00" say the same thing'),
    ]);

    const sensors: MultipleChoice = {
      ...multipleChoice,
      context:
        "| Sensor | mm |\n|---|---:|\n| A | 49,8 |\n| B | 50,4 |\n| C | 50,0 |\n| D | 49,6 |",
      options: ["A", "B", "C"].map((text, index) => ({
        isCorrect: index === 2,
        misconception: index === 2 ? null : "Reads the largest reading as the most precise",
        reason: "The precise one is closest to 50 mm.",
        text,
      })),
      question: "Which sensor is closest to the real 50 mm?",
    };

    expect(checkItem({ item: sensors, language: "en" })).toStrictEqual([
      expect.stringContaining("D can't be picked"),
    ]);
  });

  it("rejects Markdown a learner would see as marks and text a writer left unfinished", () => {
    const quoted = {
      ...multipleChoice,
      context:
        "_Presidente: A audiência é aberta.\nMoradora: Escreveram o que não puderam dizer aqui._",
    };

    expect(checkItem({ item: quoted, language: "pt" })).toStrictEqual([
      expect.stringContaining("_Presidente"),
      expect.stringContaining("aqui._"),
    ]);

    const unfinished = { ...multipleChoice, question: "[Insert the question here]" };

    expect(checkItem({ item: unfinished, language: "en" })).toStrictEqual([
      expect.stringContaining("placeholder"),
    ]);

    const [mistake, ...others] = discountMath.commonMistakes;

    const unexplained: GeneratedItem = {
      context: null,
      difficulty: "easy",
      format: "numeric",
      math: {
        ...discountMath,
        commonMistakes: [{ ...mistake!, reason: "[Insert the reason here]" }, ...others],
      },
      otherSolutions: [],
      question: "A shirt costs {price} and is {discount}% off. How much do you pay?",
    };

    expect(checkItem({ item: unexplained, language: "en" })).toStrictEqual([
      expect.stringContaining("placeholder"),
    ]);
  });

  it("rejects math outside dollar signs in any text a learner sees, and passes it between them", () => {
    const raw: MultipleChoice = {
      ...multipleChoice,
      context: "Simplify x^4 y when the bill is $5.",
      options: [
        { ...multipleChoice.options[0]!, reason: "The outlet holds C_A0." },
        { ...multipleChoice.options[1]!, text: "E_a = 50 kJ/mol" },
        multipleChoice.options[2]!,
      ],
    };

    expect(checkItem({ item: raw, language: "en" })).toStrictEqual([
      expect.stringContaining('"x^4"'),
      expect.stringContaining('"C_A0"'),
      expect.stringContaining('"E_a"'),
    ]);

    const typeset: MultipleChoice = {
      ...raw,
      context: String.raw`Simplify $x^4 y \cdot x^2$ when the bill is \$5.`,
      options: [
        { ...multipleChoice.options[0]!, reason: "The outlet holds $C_{A0}$." },
        { ...multipleChoice.options[1]!, text: "$E_a$ = 50 kJ/mol" },
        multipleChoice.options[2]!,
      ],
    };

    expect(checkItem({ item: typeset, language: "en" })).toStrictEqual([]);
  });

  it("rejects options that print the worked-out values deciding the answer", () => {
    const leaking: MultipleChoice = {
      context:
        "No mercado, um pacote com 6 maçãs custa R$ 12,00, e outro com 4 maçãs custa R$ 10,00.",
      difficulty: "easy",
      fixedOrder: false,
      format: "multipleChoice",
      image: null,
      options: [
        {
          isCorrect: true,
          misconception: null,
          reason: "12 ÷ 6 = 2.",
          text: "O de 6 maçãs, a R$ 2,00 por maçã.",
        },
        {
          isCorrect: false,
          misconception: "Escolhe o maior preço unitário",
          reason: "R$ 2,50 é mais.",
          text: "O de 4 maçãs, a R$ 2,50 por maçã.",
        },
        {
          isCorrect: false,
          misconception: "Compara totais",
          reason: "Os pacotes têm quantidades diferentes.",
          text: "O de 4 maçãs, pois custa menos no total.",
        },
      ],
      question: "Qual pacote tem o menor preço por maçã?",
      visual: null,
    };

    expect(checkItem({ item: leaking, language: "en" })).toStrictEqual([
      "Options show the worked-out values that decide the answer.",
    ]);

    const [first, second, third] = leaking.options;

    const choicesOnly = {
      ...leaking,
      options: [
        { ...first!, text: "O de 6 maçãs." },
        { ...second!, text: "O de 4 maçãs." },
        { ...third!, text: "Os dois custam o mesmo por maçã." },
      ],
    };

    const valuesAsked = {
      ...leaking,
      options: [
        { ...first!, text: "R$ 2,00" },
        { ...second!, text: "R$ 2,50" },
        { ...third!, text: "R$ 1,67" },
      ],
      question: "Quanto custa cada maçã no pacote mais barato por maçã?",
    };

    expect(checkItem({ item: choicesOnly, language: "en" })).toStrictEqual([]);
    expect(checkItem({ item: valuesAsked, language: "en" })).toStrictEqual([]);
  });

  it("keeps options that are values themselves or calculations to judge", () => {
    const point: MultipleChoice = {
      ...multipleChoice,
      context: "A matrix doubles x: [[2, 0], [0, 1]]. A point starts at (3, 4).",
      options: [
        { ...multipleChoice.options[0]!, text: "(6, 4)" },
        { ...multipleChoice.options[1]!, text: "(5, 4)" },
        { ...multipleChoice.options[2]!, text: "(3, 8)" },
      ],
      question: "Where does the point move?",
    };

    const calculations: MultipleChoice = {
      ...multipleChoice,
      options: [
        { ...multipleChoice.options[0]!, text: "Each pays (80 - 20) / 4 = 15" },
        { ...multipleChoice.options[1]!, text: "Each pays 80 / 4 = 20" },
        { ...multipleChoice.options[2]!, text: "Each pays 80 / 3 = 26.67" },
      ],
    };

    expect(checkItem({ item: point, language: "en" })).toStrictEqual([]);
    expect(checkItem({ item: calculations, language: "en" })).toStrictEqual([]);
  });

  it("rejects a reason that points at another option by its place", () => {
    const item = {
      ...multipleChoice,
      options: multipleChoice.options.map((option, index) =>
        index === 0
          ? { ...option, reason: "Like the second option, but removing the extra first." }
          : option,
      ),
    };

    expect(checkItem({ item, language: "en" })).toStrictEqual([
      'A reason points at an option by its place ("second option"); options are shuffled, so name it by what it says.',
    ]);
  });

  it("enforces the exam's number of options", () => {
    expect(checkItem({ item: multipleChoice, language: "en", optionCount: 5 })).toStrictEqual([
      "Has 3 options instead of 5.",
    ]);
  });

  it("rejects an item in a different format than requested", () => {
    expect(
      checkItem({ expectedFormat: "trueFalse", item: multipleChoice, language: "en" }),
    ).toStrictEqual(["Is multipleChoice instead of trueFalse."]);
  });

  it("requires a misconception for false statements only", () => {
    const statement = {
      context: null,
      difficulty: "easy" as const,
      format: "trueFalse" as const,
      image: null,
      misconception: null,
      reason: "The law applies to every contract.",
      statement: "The rule applies only to written contracts.",
      visual: null,
    };

    expect(checkItem({ item: { ...statement, isTrue: true }, language: "en" })).toStrictEqual([]);

    expect(checkItem({ item: { ...statement, isTrue: false }, language: "en" })).toStrictEqual([
      "A false statement has no misconception.",
    ]);
  });

  it("requires key points and a sample answer for typed and spoken items", () => {
    const item: GeneratedItem = {
      acceptedAnswers: ["car", "Car."],
      context: null,
      difficulty: "easy",
      format: "spoken",
      keyPoints: ["Names the vehicle", "names the vehicle"],
      question: "What do you call a vehicle with four wheels?",
      sampleAnswer: "",
    };

    expect(checkItem({ item, language: "en" })).toStrictEqual([
      "Two key points are the same.",
      "Two accepted answers are the same.",
      "Has no sample answer.",
    ]);
  });

  it("rejects a sample answer that gives none of the accepted answers", () => {
    const item: GeneratedItem = {
      acceptedAnswers: ["8", "oito"],
      context: null,
      difficulty: "easy",
      format: "typed",
      image: null,
      keyPoints: ["Counts the days"],
      question: "Quantos dias tem a semana de prova?",
      sampleAnswer: "São 7 dias.",
      visual: null,
    };

    expect(checkItem({ item, language: "pt" })).toStrictEqual([
      expect.stringContaining("none of the accepted answers"),
    ]);
  });

  it("gives every rubric row its points, or none", () => {
    const item: GeneratedItem = {
      context: null,
      difficulty: "medium",
      format: "essay",
      keyPoints: ["Names a cause of the war"],
      question: "Evaluate the extent to which trade caused the war.",
      rubric: [
        { criterion: "Thesis", description: "Makes a defensible claim.", points: 1 },
        { criterion: "Evidence", description: "Supports the claim with evidence.", points: null },
      ],
      sampleOutline: "Claim, two pieces of evidence, reasoning.",
    };

    expect(checkItem({ item, language: "en" })).toStrictEqual([
      "Only some rubric rows have points.",
    ]);

    const pointed = item.rubric.map((row) => ({ ...row, points: 2 }));

    expect(checkItem({ item: { ...item, rubric: pointed }, language: "en" })).toStrictEqual([]);
  });

  it("requires pairs and steps a learner can tell apart", () => {
    expect(
      checkItem({
        item: {
          difficulty: "easy",
          format: "matchPairs",
          pairs: [
            { left: "Mitochondria", right: "Energy" },
            { left: "Ribosome", right: "energy" },
          ],
          question: "Match each part to its job.",
          reason: "Each part has one job.",
        },
        language: "en",
      }),
    ).toStrictEqual(["Two right items are the same."]);

    expect(
      checkItem({
        item: {
          difficulty: "easy",
          format: "order",
          question: "Order the steps.",
          reason: "One after the other.",
          steps: ["Mix", "Bake", "mix"],
        },
        language: "en",
      }),
    ).toStrictEqual(["Two steps are the same."]);
  });

  it("recomputes numeric items from their math", () => {
    const item: GeneratedItem = {
      context: null,
      difficulty: "easy",
      format: "numeric",
      math: {
        answer: 12,
        commonMistakes: [{ expression: "a + b", misconception: "Adds", reason: "Multiply." }],
        solution: "a * b",
        steps: [],
        tolerance: { kind: "absolute", value: 0 },
        unit: null,
        variables: [
          { max: 9, min: 1, name: "a", step: 1, unit: null, value: 3 },
          { max: 9, min: 1, name: "b", step: 1, unit: null, value: 5 },
        ],
      },
      otherSolutions: [],
      question: "What is {a} times {b}?",
    };

    expect(checkItem({ item, language: "en" })).toStrictEqual([
      "The stated answer 12 doesn't match the computed 15.",
    ]);
  });
});

describe(findOwnEmDashes, () => {
  it("finds em dashes in our own wording, such as an essay rubric, and not in quoted support text", () => {
    const essay = {
      context: "A SRA. LORENA — Concluo minha comunicação.",
      difficulty: "medium" as const,
      format: "essay" as const,
      keyPoints: ["Uma proposta de intervenção completa"],
      question: "Redija um texto dissertativo-argumentativo.",
      rubric: [
        {
          criterion: "Competência 1 — norma culta",
          description: "Domina a escrita.",
          points: null,
        },
        { criterion: "Competência 2", description: "Compreende a proposta.", points: null },
      ],
      sampleOutline: "Tese, dois argumentos e proposta.",
    };

    expect(findOwnEmDashes(essay)).toStrictEqual([expect.stringContaining("Competência 1")]);

    expect(
      findOwnEmDashes({ ...essay, rubric: [{ ...essay.rubric[0]!, criterion: "Competência 1" }] }),
    ).toStrictEqual([]);
  });
});
