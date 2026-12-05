import { type WrittenScreen } from "@zoonk/ai/tasks/lesson-writer/written-lesson-schema";
import { describe, expect, it } from "vitest";
import { hubMap, temperatureSpec, writtenTemperatureLesson } from "./_test-utils/written-lessons";
import { repairScreenText, repairWrittenLesson } from "./lesson-repairs";

function check(options: { isCorrect: boolean; text: string }[]): WrittenScreen {
  return {
    basis: null,
    context: "| Sensor | mm |\n|---|---|\n| **A | 49,8 |",
    image: null,
    kind: "check",
    options: options.map((option) => ({ ...option, picture: null, reason: "Porque **sim." })),
    question: "Qual sensor mede melhor?",
    standsAlone: false,
    visual: null,
  };
}

const spec = temperatureSpec();

function quoteAfterRepair({ quote, text, title }: { quote: string; text: string; title: string }) {
  const explanation: WrittenScreen = {
    exampleLineIdea: null,
    explore: null,
    image: null,
    kind: "explanation",
    text,
    title,
    visual: null,
  };

  const question: WrittenScreen = {
    basis: { quote, screen: 1 },
    context: null,
    image: null,
    kind: "check",
    options: ["A thousand", "A hundred"].map((option, index) => ({
      isCorrect: index === 0,
      picture: null,
      reason: "Count the zeros.",
      text: option,
    })),
    question: "How many cells?",
    standsAlone: false,
    visual: null,
  };

  const [, repaired] = repairWrittenLesson({
    language: "en",
    lesson: { screens: [explanation, question], summary: hubMap(["One idea."]) },
    spec,
  }).screens;

  return repaired?.kind === "check" ? repaired.basis?.quote : null;
}

describe(repairWrittenLesson, () => {
  it("repairs feedback without changing what the code runner compares", () => {
    const fields = { expectedOutput: "Thank you!.", starterCode: 'print("Thank you!.")' };

    const content = {
      check: { explanation: "The program prints `Thank you!`." },
      fields,
      prompt: "Finish the receipt.",
    };

    const repaired = repairScreenText({
      content: JSON.stringify(content),
      kind: "activity",
      template: "codeRunner",
    });

    expect(repaired).toMatchObject({
      content: JSON.stringify({
        ...content,
        check: { explanation: "The program prints `Thank you!`" },
      }),
    });
  });

  it("puts LaTeX a writer left outside math into math, in screens, options and the quote that cites it", () => {
    const result = "So 0.000406 m = 4.06 × 10^{-4} m.";

    const worked: WrittenScreen = {
      image: null,
      kind: "workedExample",
      problem: "Write 0.000406 m in scientific notation.",
      result,
      steps: [
        { math: String.raw`0.000406 \to 4.06`, text: "Move the decimal point 4 places right." },
      ],
      title: "Writing a tiny number",
      visual: null,
    };

    const quoted: WrittenScreen = {
      basis: { quote: result, screen: 1 },
      context: "A sensor log stores a tiny gap as 7.02 × 10^{-5} m.",
      image: null,
      kind: "check",
      options: ["0.0000702 m", "7.02 × 10^5 m"].map((text, index) => ({
        isCorrect: index === 0,
        picture: null,
        reason: "Move the point 5 places left.",
        text,
      })),
      question: "Which decimal measurement does that notation represent?",
      standsAlone: false,
      visual: null,
    };

    const activity: WrittenScreen = {
      content: JSON.stringify({ fields: { max: 10, min: 0 }, prompt: "Move the dot to 10^{1}." }),
      kind: "activity",
      template: "numberLine",
    };

    const repaired = repairWrittenLesson({
      language: "en",
      lesson: {
        screens: [worked, quoted, activity],
        summary: hubMap(["Small numbers get powers like 10^{-3}."]),
      },
      spec,
    });

    const [example, question, play] = repaired.screens;

    expect(play?.kind === "activity" && play.content).toContain("Move the dot to $10^{1}$.");

    const wrapped = "So 0.000406 m = 4.06 × $10^{-4}$ m.";

    expect(example?.kind === "workedExample" && example).toMatchObject({
      result: wrapped,
      steps: [{ math: String.raw`0.000406 \to 4.06` }],
    });

    expect(question?.kind === "check" && question).toMatchObject({
      basis: { quote: wrapped },
      context: "A sensor log stores a tiny gap as 7.02 × $10^{-5}$ m.",
      options: [{ text: "0.0000702 m" }, { text: "7.02 × $10^{5}$ m" }],
    });

    expect(repaired.summary.ideas[0]?.text).toBe("Small numbers get powers like $10^{-3}$.");
  });

  it("keeps a quote unwrapped when a power code can't wrap on its screen's line kept the screen unwrapped", () => {
    const sentence = "It contains 10^3 cells.";

    const explanation: WrittenScreen = {
      exampleLineIdea: null,
      explore: null,
      image: null,
      kind: "explanation",
      text: `Its area is x^2. ${sentence}`,
      title: "A kit",
      visual: null,
    };

    const quoted: WrittenScreen = {
      basis: { quote: sentence, screen: 1 },
      context: null,
      image: null,
      kind: "check",
      options: ["A thousand", "A hundred"].map((text, index) => ({
        isCorrect: index === 0,
        picture: null,
        reason: "Count the zeros.",
        text,
      })),
      question: "How many cells?",
      standsAlone: false,
      visual: null,
    };

    const [kit, question] = repairWrittenLesson({
      language: "en",
      lesson: { screens: [explanation, quoted], summary: hubMap(["One idea."]) },
      spec,
    }).screens;

    expect(kit?.kind === "explanation" && kit.text).toBe(`Its area is x^2. ${sentence}`);
    expect(question?.kind === "check" && question.basis?.quote).toBe(sentence);
  });

  it("matches a quote as its basis is checked: trimmed, against the cited screen's body", () => {
    const sentence = "Each kit holds 10^3 cells.";

    expect(quoteAfterRepair({ quote: ` ${sentence} `, text: sentence, title: "A kit" })).toBe(
      " Each kit holds $10^{3}$ cells. ",
    );

    expect(
      quoteAfterRepair({ quote: sentence, text: `Its area is x^2. ${sentence}`, title: sentence }),
    ).toBe(sentence);

    expect(
      quoteAfterRepair({
        quote: "Each kit holds 10^3 cells, enough for one slide.",
        text: "Each kit holds 10^3 cells — enough for one slide.",
        title: "A kit",
      }),
    ).toBe("Each kit holds $10^{3}$ cells, enough for one slide.");
  });

  it("moves a minus written after the money mark in text, tables, activities and the quote that cites it, keeping the amount", () => {
    const sentence = "The balance ends at $ -12,34 after the refund.";

    const explanation: WrittenScreen = {
      exampleLineIdea: null,
      explore: null,
      image: null,
      kind: "explanation",
      text: `${sentence}\n\n| Item | Amount |\n|---|---:|\n| Balance | $ -12,34 |`,
      title: "A negative balance",
      visual: null,
    };

    const activity: WrittenScreen = {
      content: JSON.stringify({ check: { options: [{ text: "$ -12,34" }] } }),
      kind: "activity",
      template: "formulaModel",
    };

    const quoted: WrittenScreen = {
      basis: { quote: sentence, screen: 1 },
      context: null,
      image: null,
      kind: "check",
      options: ["$ -12,34", "$ 12,34"].map((text, index) => ({
        isCorrect: index === 0,
        picture: null,
        reason: "That's the balance.",
        text,
      })),
      question: "What's the balance?",
      standsAlone: false,
      visual: null,
    };

    const [text, play, question] = repairWrittenLesson({
      language: "en",
      lesson: { screens: [explanation, activity, quoted], summary: hubMap(["One idea."]) },
      spec,
    }).screens;

    const fixed = "-$ 12,34";

    expect(text?.kind === "explanation" && text.text).toBe(
      `The balance ends at ${fixed} after the refund.\n\n| Item | Amount |\n|---|---:|\n| Balance | ${fixed} |`,
    );

    expect(play?.kind === "activity" && play.content).toContain(fixed);
    expect(question?.kind === "check" && question.options[0]?.text).toBe(fixed);

    expect(question?.kind === "check" && question.basis?.quote).toBe(
      `The balance ends at ${fixed} after the refund.`,
    );
  });

  it("moves a minus only in an activity's prose, leaving its program and expected output as written", () => {
    const fields = {
      editableLines: [2],
      expectedOutput: "$-2400.00",
      language: "python",
      solution: 'balance = -2400\nprint("$" + format(balance, ".2f"))',
      starterCode: "balance = -2400\nprint(balance)",
    };

    const exercise: WrittenScreen = {
      content: JSON.stringify({
        check: { explanation: "After rent, the balance is $-2400.00.", kind: "interaction" },
        fields,
      }),
      kind: "activity",
      template: "codeRunner",
    };

    const [repaired] = repairWrittenLesson({
      language: "en",
      lesson: { screens: [exercise], summary: hubMap(["Format money with two decimals."]) },
      spec,
    }).screens;

    const content: unknown = JSON.parse(repaired?.kind === "activity" ? repaired.content : "{}");

    expect(content).toStrictEqual({
      check: { explanation: "After rent, the balance is -$2400.00.", kind: "interaction" },
      fields,
    });
  });

  it("keeps code in a screen's text as written while repairing its words", () => {
    const code = ["```python", 'print("$-5")', "```"];

    const explanation: WrittenScreen = {
      exampleLineIdea: null,
      explore: null,
      image: null,
      kind: "explanation",
      text: ["The balance is $-5 and `<div>` holds it. **Run this:", ...code].join("\n"),
      title: "What does `<div>` hold?",
      visual: null,
    };

    const [repaired] = repairWrittenLesson({
      language: "en",
      lesson: { screens: [explanation], summary: hubMap(["Money in code stays code."]) },
      spec,
    }).screens;

    expect(repaired).toMatchObject({
      text: ["The balance is -$5 and `<div>` holds it. Run this:", ...code].join("\n"),
      title: "What does `<div>` hold?",
    });
  });

  it("leaves a lesson with nothing to repair as it was", () => {
    const lesson = writtenTemperatureLesson();

    expect(repairWrittenLesson({ language: "en", lesson, spec })).toStrictEqual(lesson);
  });

  it("takes out marks learners would see, in every text and the map, keeping the map's labels and shape", () => {
    const lesson = {
      screens: [check([{ isCorrect: true, text: "Sensor **A" }])],
      summary: {
        ideas: [
          { label: "Sensor A", text: "A medida **exata vem do sensor A." },
          { label: "Sensor B", text: "O sensor B erra mais." },
        ],
        shape: "nested" as const,
      },
    };

    const repaired = repairWrittenLesson({ language: "pt", lesson, spec });

    expect(repaired.summary).toStrictEqual({
      ideas: [
        { label: "Sensor A", text: "A medida exata vem do sensor A." },
        { label: "Sensor B", text: "O sensor B erra mais." },
      ],
      shape: "nested",
    });

    expect(repaired.screens[0]).toMatchObject({
      context: "| Sensor | mm |\n|---|---|\n| A | 49,8 |",
      options: [{ reason: "Porque sim.", text: "Sensor A" }],
    });
  });

  it("repairs an activity's prose and a math check's wrong-answer reasons like every other text, but never a label", () => {
    const lesson = writtenTemperatureLesson();
    const [mathCheck, activity] = [lesson.screens[3], lesson.screens[5]];

    if (mathCheck?.kind !== "mathCheck" || activity?.kind !== "activity") {
      throw new Error("Screen 4 is a math check and screen 6 an activity.");
    }

    const [mistake, ...others] = mathCheck.math.commonMistakes;
    const content: object = JSON.parse(activity.content);
    const label = "The 10^{-5} scale";

    const flawed = {
      ...lesson,
      screens: lesson.screens.map((screen, index) => {
        if (index === 3) {
          const reason = "A rise adds **degrees; the sensor resolves 10^{-5} °C.";
          const commonMistakes = [{ ...mistake!, reason }, ...others];
          return { ...mathCheck, math: { ...mathCheck.math, commonMistakes } };
        }

        return index === 5
          ? { ...activity, content: JSON.stringify({ ...content, prompt: "Follow the **dot." }) }
          : screen;
      }),
      summary: { ideas: [{ label, text: "A rise moves up the thermometer." }], shape: "hub" },
    } satisfies typeof lesson;

    const repaired = repairWrittenLesson({ language: "en", lesson: flawed, spec });
    const [reasoned, played] = [repaired.screens[3], repaired.screens[5]];

    expect(reasoned?.kind === "mathCheck" && reasoned.math.commonMistakes[0]?.reason).toBe(
      "A rise adds degrees; the sensor resolves $10^{-5}$ °C.",
    );

    expect(played?.kind === "activity" && JSON.parse(played.content)).toMatchObject({
      prompt: "Follow the dot.",
    });

    expect(repaired.summary.ideas[0]?.label).toBe(label);
  });

  it("repairs a question's basis quote like the line it copies, so it still matches", () => {
    const explanation = {
      exampleLineIdea: null,
      explore: null,
      image: null,
      kind: "explanation" as const,
      text: "O sensor A erra menos que [o sensor B](https://example.com).",
      title: "Precisão",
      visual: null,
    };

    const question = {
      ...check([{ isCorrect: true, text: "Sensor A" }]),
      basis: { quote: "O sensor A erra menos que [o sensor B](https://example.com).", screen: 1 },
    };

    const repaired = repairWrittenLesson({
      language: "pt",
      lesson: { screens: [explanation, question], summary: hubMap(["Ideia."]) },
      spec,
    });

    expect(repaired.screens[0]).toMatchObject({ text: "O sensor A erra menos que o sensor B." });

    expect(repaired.screens[1]).toMatchObject({
      basis: { quote: "O sensor A erra menos que o sensor B.", screen: 1 },
    });
  });

  it("drops an option written twice while two options stay, keeping the right one", () => {
    const twins = check([
      { isCorrect: false, text: "R$ 15" },
      { isCorrect: true, text: "R$ 15,00" },
      { isCorrect: false, text: "R$ 20" },
    ]);

    const alone = check([
      { isCorrect: true, text: "R$ 15" },
      { isCorrect: false, text: "R$ 15,00" },
    ]);

    const repaired = repairWrittenLesson({
      language: "pt",
      lesson: { screens: [twins, alone], summary: hubMap(["Ideia."]) },
      spec,
    });

    const texts = repaired.screens.map((screen) =>
      screen.kind === "check" ? screen.options.map((option) => option.text) : [],
    );

    expect(texts).toStrictEqual([
      ["R$ 15,00", "R$ 20"],
      ["R$ 15", "R$ 15,00"],
    ]);
  });

  it("gives a screen planned with the picture before it that exact picture, and leaves others", () => {
    const lesson = writtenTemperatureLesson();
    const heart = "The heart from the front, its four chambers labeled";

    const shared = {
      ...spec,
      screens: spec.screens.map((screen, index) =>
        index < 2 ? { ...screen, visual: heart, visualKind: "picture" as const } : screen,
      ),
    };

    const drawn = { alt: "A heart with four chambers.", prompt: heart };
    const [hook, explanation] = lesson.screens;

    if (hook?.kind !== "hookText" || explanation?.kind !== "explanation") {
      throw new Error("The lesson opens on a scene and an explanation.");
    }

    const written = {
      ...lesson,
      screens: [
        { ...hook, image: drawn },
        { ...explanation, image: { alt: "Another heart.", prompt: "A heart" } },
        ...lesson.screens.slice(2),
      ],
    };

    const repaired = repairWrittenLesson({ language: "en", lesson: written, spec: shared });

    expect(
      repaired.screens.slice(0, 2).map((screen) => "image" in screen && screen.image),
    ).toStrictEqual([drawn, drawn]);

    expect(repairWrittenLesson({ language: "en", lesson: written, spec }).screens[1]).toStrictEqual(
      written.screens[1],
    );
  });
});
