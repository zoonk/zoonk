import {
  type WrittenLesson,
  type WrittenScreen,
} from "@zoonk/ai/tasks/lesson-writer/written-lesson-schema";
import { type CourseLevel } from "@zoonk/db";
import { describe, expect, it } from "vitest";
import { censoLiteracyTable, regionLiteracyChart } from "./_test-utils/data-tables";
import {
  hubMap,
  temperatureGuess,
  temperatureSpec,
  writtenTemperatureLesson,
  writtenTypedAnswer,
} from "./_test-utils/written-lessons";
import { checkScreenText, checkWrittenLesson, toReviewedLesson } from "./lesson-code-checks";

type CheckOptions = {
  allowActivityFallback?: boolean;
  data?: ReturnType<typeof censoLiteracyTable>[];
  language?: string;
  level?: CourseLevel;
  shortAnswers?: boolean;
  spec?: ReturnType<typeof temperatureSpec>;
};

function check(lesson: WrittenLesson, options: CheckOptions = {}) {
  return checkWrittenLesson({
    language: "en",
    lesson,
    level: "beginner",
    spec: temperatureSpec(),
    ...options,
  });
}

const INTERMEDIATE: CheckOptions = { level: "intermediate" };

const GUESS_AT = 2;

function guessPlanned(): CheckOptions {
  const spec = temperatureSpec();

  const guess = {
    ...spec.screens[1]!,
    kind: "guess" as const,
    visual: null,
    visualKind: "none" as const,
  };

  return { spec: { ...spec, screens: spec.screens.toSpliced(GUESS_AT, 0, guess) } };
}

function withGuess(guess: WrittenScreen): WrittenLesson {
  const lesson = writtenTemperatureLesson();

  const screens = lesson.screens.map((screen) =>
    "basis" in screen && screen.basis && screen.basis.screen > GUESS_AT
      ? { ...screen, basis: { ...screen.basis, screen: screen.basis.screen + 1 } }
      : screen,
  );

  return { ...lesson, screens: screens.toSpliced(GUESS_AT, 0, guess) };
}

function withScreen(index: number, screen: WrittenScreen): WrittenLesson {
  const lesson = writtenTemperatureLesson();

  return {
    ...lesson,
    screens: lesson.screens.map((current, at) => (at === index ? screen : current)),
  };
}

function explanation(text: string): Extract<WrittenScreen, { kind: "explanation" }> {
  return {
    exampleLineIdea: null,
    explore: null,
    image: null,
    kind: "explanation",
    text,
    title: "An idea",
    visual: null,
  };
}

function labeledOption(text: string, isCorrect = false) {
  return { isCorrect, picture: null, reason: `${text} is what the picture shows.`, text };
}

function codesOf(lesson: WrittenLesson, options: CheckOptions = {}) {
  return check(lesson, options).problems.map((problem) => [problem.screen, problem.code]);
}

describe(checkWrittenLesson, () => {
  it("keeps every picture the plan asks for, on screens in a row too", () => {
    const lesson = writtenTemperatureLesson();
    const picture = { alt: "A thermometer.", prompt: "A thermometer from −5 °C to 5 °C." };
    const spec = temperatureSpec();

    const planned = {
      ...spec,
      screens: spec.screens.map((screen, index) =>
        index === 2 ? { ...screen, visual: "The thermometer again." } : screen,
      ),
    };

    const checked = checkWrittenLesson({
      language: "en",
      lesson: {
        ...lesson,
        screens: lesson.screens.map((screen, index) =>
          index === 2 && screen.kind === "workedExample" ? { ...screen, image: picture } : screen,
        ),
      },
      level: "beginner",
      spec: planned,
    });

    expect(checked.screens[1]?.ok && checked.screens[1].content).toHaveProperty("image");
    expect(checked.screens[2]?.ok && checked.screens[2].content).toMatchObject({ image: picture });
  });

  it("shows the picture, table or chart a screen points at, even where the plan drew none", () => {
    const application = writtenTemperatureLesson().screens[7];

    if (application?.kind !== "check") {
      throw new Error("Screen 8 is a check.");
    }

    const picture = { alt: "A street thermometer at −6 °C.", prompt: "A street thermometer." };

    const pointing = {
      ...application,
      context: "In the picture, a street thermometer shows −6 °C.",
    };

    expect(codesOf(withScreen(7, pointing))).toStrictEqual([[7, "visual"]]);

    const shown = check(withScreen(7, { ...pointing, image: { ...picture, parts: null } }));

    expect(shown.problems).toStrictEqual([]);
    expect(shown.screens[7]?.ok && shown.screens[7].content).toMatchObject({ image: picture });

    const table = explanation(
      "The table below shows the morning.\n\n| Hour | °C |\n|---|---:|\n| 6 am | −6 |",
    );

    expect(codesOf(withScreen(4, table))).toStrictEqual([]);

    expect(codesOf(withScreen(4, explanation("The chart below shows the morning.")))).toStrictEqual(
      [[4, "visual"]],
    );
  });

  it("keeps the picture the plan gives a question, and flags a question planned with one that shows none", () => {
    const question = writtenTemperatureLesson().screens[6];

    if (question?.kind !== "check") {
      throw new Error("Screen 7 is a check.");
    }

    const spec = temperatureSpec();

    const planned = {
      ...spec,
      screens: spec.screens.map((screen, index) =>
        index === 6
          ? {
              ...screen,
              visual: "Two thermometers, at −2 °C and at 3 °C.",
              visualKind: "picture" as const,
            }
          : screen,
      ),
    };

    const image = {
      alt: "Two thermometers side by side: the left one at −2 °C, the right one at 3 °C.",
      parts: null,
      prompt: "Two thermometers side by side, the left at −2 °C and the right at 3 °C.",
    };

    const pictured = check(withScreen(6, { ...question, image }), { spec: planned });

    expect(pictured.problems).toStrictEqual([]);

    expect(pictured.screens[6]?.ok && pictured.screens[6].content).toMatchObject({
      image: { alt: image.alt, prompt: image.prompt },
    });

    expect(codesOf(writtenTemperatureLesson(), { spec: planned })).toContainEqual([
      6,
      "plannedVisual",
    ]);

    const optionPictures = {
      ...question,
      options: question.options.map((option, index) => ({
        ...option,
        picture: { alt: `Thermometer ${index + 1}`, prompt: `A thermometer, number ${index + 1}` },
      })),
    };

    expect(codesOf(withScreen(6, optionPictures), { spec: planned })).not.toContainEqual([
      6,
      "plannedVisual",
    ]);
  });

  it("keeps the picture the plan gives a question that calculates, and flags one that shows none", () => {
    const question = writtenTemperatureLesson().screens[3];

    if (question?.kind !== "mathCheck") {
      throw new Error("Screen 4 is a math check.");
    }

    const spec = temperatureSpec();

    const planned = {
      ...spec,
      screens: spec.screens.map((screen, index) =>
        index === 3
          ? { ...screen, visual: "A thermometer and its scale.", visualKind: "picture" as const }
          : screen,
      ),
    };

    const image = { alt: "A thermometer with a scale.", prompt: "A thermometer with a scale." };
    const pictured = check(withScreen(3, { ...question, image }), { spec: planned });

    expect(pictured.problems).toStrictEqual([]);
    expect(pictured.screens[3]?.ok && pictured.screens[3].content).toMatchObject({ image });

    expect(codesOf(writtenTemperatureLesson(), { spec: planned })).toContainEqual([
      3,
      "plannedVisual",
    ]);
  });

  it("keeps the numbered picture a question asks about, even where the plan drew none", () => {
    const application = writtenTemperatureLesson().screens[7];

    if (application?.kind !== "check") {
      throw new Error("Screen 8 is a check.");
    }

    const image = {
      alt: "A thermometer from −10 °C to 10 °C: 1 sits low on the scale, 2 at its middle line, 3 just above it.",
      parts: ["−6 °C mark", "zero mark", "3 °C mark"],
      prompt: "A thermometer from −10 °C to 10 °C.",
    };

    const numbered = {
      ...application,
      context: null,
      image,
      options: [
        { isCorrect: true, picture: null, reason: "Water freezes at zero.", text: "2" },
        { isCorrect: false, picture: null, reason: "That's below freezing.", text: "1" },
        { isCorrect: false, picture: null, reason: "That's above freezing.", text: "3" },
      ],
      question: "Which number marks where water freezes?",
    };

    const shown = check(withScreen(7, numbered));

    expect(shown.problems).toStrictEqual([]);
    expect(shown.screens[7]?.ok && shown.screens[7].content).toMatchObject({ image });
  });

  it("asks a numbered picture's alt to place each number, and takes other numbers as answers", () => {
    const application = writtenTemperatureLesson().screens[7];

    if (application?.kind !== "check") {
      throw new Error("Screen 8 is a check.");
    }

    const numbered = {
      ...application,
      context: null,
      image: {
        alt: "A thermometer from −10 °C to 10 °C with three numbered marks.",
        parts: ["−6 °C mark", "zero mark", "3 °C mark"],
        prompt: "A thermometer from −10 °C to 10 °C.",
      },
      options: [labeledOption("2", true), labeledOption("1"), labeledOption("3")],
      question: "Which number marks where water freezes?",
    };

    expect(codesOf(withScreen(7, numbered))).toStrictEqual([[7, "visual"]]);

    const counted = {
      ...application,
      context: "In the picture, a bicycle leans on a wall.",
      image: {
        alt: "A bicycle with two wheels stands beside a wall.",
        parts: null,
        prompt: "A bicycle leaning on a brick wall.",
      },
      options: [labeledOption("2", true), labeledOption("1"), labeledOption("More than two")],
      question: "How many wheels are on the bicycle in the picture?",
    };

    expect(codesOf(withScreen(7, counted))).toStrictEqual([]);
  });

  it("keeps a question's picture options, even where the plan drew none", () => {
    const application = writtenTemperatureLesson().screens[7];

    if (application?.kind !== "check") {
      throw new Error("Screen 8 is a check.");
    }

    const pictured = {
      ...application,
      context: null,
      options: [
        {
          isCorrect: true,
          picture: { alt: "A glass tube with a red line", prompt: "A glass thermometer, alone" },
          reason: "A liquid thermometer has a glass tube.",
          text: "Liquid thermometer",
        },
        {
          isCorrect: false,
          picture: { alt: "A small screen with digits", prompt: "A digital thermometer, alone" },
          reason: "That one shows digits on a screen.",
          text: "Digital thermometer",
        },
      ],
      question: "Which one is a liquid thermometer?",
    };

    const shown = check(withScreen(7, pictured));
    const content = shown.screens[7]?.ok ? shown.screens[7].content : null;

    expect(content && "options" in content && content.options).toStrictEqual(
      expect.arrayContaining([expect.objectContaining({ picture: expect.any(Object) })]),
    );

    const bothDrawings = {
      alt: "1 is a glass tube; 2 is a screen",
      prompt: "Two thermometers, 1 and 2",
    };

    const samePicture = {
      ...pictured,
      options: pictured.options.map((option) => ({ ...option, picture: bothDrawings })),
    };

    expect(codesOf(withScreen(7, samePicture))).toStrictEqual([[7, "visual"]]);
  });

  it("draws the picture a teaching screen points at, even a diagram the plan didn't ask for", () => {
    const diagram = explanation(
      "In the diagram, the arrow climbs from −3 °C to zero, then two more degrees.",
    );

    const picture = {
      alt: "A thermometer with an arrow from −3 °C up to 2 °C.",
      prompt: "A thermometer from −5 °C to 5 °C with an arrow from −3 °C up to 2 °C.",
    };

    expect(codesOf(withScreen(4, diagram))).toStrictEqual([[4, "visual"]]);

    const shown = check(withScreen(4, { ...diagram, image: picture }));

    expect(shown.problems).toStrictEqual([]);
    expect(shown.screens[4]?.ok && shown.screens[4].content).toMatchObject({ image: picture });

    const versions = explanation(
      "Version 1 counts from −3 °C straight to 2 °C; version 2 stops at zero first.",
    );

    const compared = check(withScreen(4, { ...versions, image: picture }));

    expect(compared.problems).toStrictEqual([]);

    expect(compared.screens[4]?.ok && compared.screens[4].content).toMatchObject({
      image: picture,
    });
  });

  it("keeps the personal example slot of every explanation whose writer left one", () => {
    const second = {
      ...explanation("Zero is just a mark on the way up. Count the degrees to zero, then past it."),
      exampleLineIdea: "Another cold morning.",
      explore: null,
    };

    const result = check(withScreen(4, second));

    expect(result.problems).toStrictEqual([]);

    expect(
      result.screens.map((screen) => screen.ok && "exampleLineSlot" in screen.content),
    ).toStrictEqual([false, true, false, false, true, false, false, false]);
  });

  it("passes a lesson that follows its plan and converts every screen", () => {
    const result = check(writtenTemperatureLesson());

    expect(result.problems).toStrictEqual([]);

    expect(result.screens.map((screen) => screen.ok && screen.kind)).toStrictEqual([
      "hook",
      "explanation",
      "workedExample",
      "check",
      "explanation",
      "activity",
      "check",
      "check",
    ]);
  });

  it("requires one screen per planned screen", () => {
    const lesson = writtenTemperatureLesson();

    expect(codesOf({ ...lesson, screens: lesson.screens.slice(0, -1) })).toContainEqual([
      null,
      "screenCount",
    ]);
  });

  it("rejects kinds the plan doesn't allow and activities on other templates", () => {
    expect(
      codesOf(withScreen(1, { image: null, kind: "hookText", text: "A fact.", visual: null })),
    ).toContainEqual([1, "screenKind"]);

    const activity = writtenTemperatureLesson().screens[5];

    expect(activity?.kind).toBe("activity");

    expect(
      codesOf(withScreen(5, { ...activity, template: "categorize" } as WrittenScreen)),
    ).toContainEqual([5, "activityTemplate"]);
  });

  it("lets an activity become a check only after the fix pass", () => {
    const application = writtenTemperatureLesson().screens[7];

    if (application?.kind !== "check") {
      throw new Error("Screen 8 is a check.");
    }

    const fallback = {
      ...application,
      basis: { quote: "First climb to zero: that takes 3 degrees.", screen: 3 },
      question: "Where does the dot stop after the rise?",
    };

    expect(codesOf(withScreen(5, fallback))).toContainEqual([5, "screenKind"]);
    expect(codesOf(withScreen(5, fallback), { allowActivityFallback: true })).toStrictEqual([]);
  });

  it("requires a templated application to use its activity and permits a check after fixing", () => {
    const original = temperatureSpec();

    const spec = {
      ...original,
      screens: original.screens.map((screen) =>
        screen.kind === "application"
          ? { ...screen, activityTemplate: "numberLine", visualKind: "template" as const }
          : screen,
      ),
    };

    const lesson = writtenTemperatureLesson();
    const activity = lesson.screens[5];

    if (activity?.kind !== "activity") {
      throw new Error("Screen 6 is an activity.");
    }

    expect(codesOf(lesson, { spec })).toContainEqual([7, "screenKind"]);
    expect(codesOf(lesson, { allowActivityFallback: true, spec })).toStrictEqual([]);
    expect(codesOf(withScreen(7, activity), { spec })).toStrictEqual([]);
    expect(codesOf(withScreen(7, activity))).toContainEqual([7, "screenKind"]);

    const asReading = codesOf(withScreen(7, explanation("A rise takes the dot up.")), { spec });

    expect(asReading).toContainEqual([7, "screenKind"]);
    expect(asReading).not.toContainEqual([7, "plannedVisual"]);

    expect(
      codesOf(withScreen(7, { ...activity, template: "categorize" }), { spec }),
    ).toContainEqual([7, "activityTemplate"]);
  });

  it("reports content that breaks the step contract or the activity rules", () => {
    const twoCorrect: WrittenScreen = {
      basis: null,
      context: null,
      image: null,
      kind: "check",
      options: [
        { isCorrect: true, picture: null, reason: "Right.", text: "2 °C" },
        { isCorrect: true, picture: null, reason: "Also right?", text: "3 °C" },
      ],
      question: "Which one?",
      standsAlone: false,
      visual: null,
    };

    const wrongActivityAnswer = {
      content: JSON.stringify({
        check: {
          answer: 6,
          explanation: "Why.",
          kind: "numeric",
          question: "Where?",
          tolerance: { kind: "absolute", value: 0 },
        },
        fields: {
          label: "Temperature",
          max: 7,
          min: -5,
          moves: [{ by: 3 }, { by: 5 }],
          start: -3,
          step: 1,
        },
        prompt: "Move the dot.",
      }),
      kind: "activity",
      template: "numberLine",
    } as const;

    expect(codesOf(withScreen(3, twoCorrect))).toContainEqual([3, "invalidContent"]);
    expect(codesOf(withScreen(5, wrongActivityAnswer))).toContainEqual([5, "invalidContent"]);

    expect(
      codesOf(withScreen(5, { content: "{ not json", kind: "activity", template: "numberLine" })),
    ).toContainEqual([5, "invalidContent"]);
  });

  it("recomputes calculations written as data", () => {
    const mathCheck = writtenTemperatureLesson().screens[3];

    if (mathCheck?.kind !== "mathCheck") {
      throw new Error("Screen 4 is a calculation.");
    }

    const wrongAnswer = { ...mathCheck, math: { ...mathCheck.math, answer: 11 } };

    expect(check(withScreen(3, wrongAnswer)).problems).toContainEqual({
      code: "invalidContent",
      problem: "The stated answer 11 doesn't match the computed 3.",
      screen: 3,
    });
  });

  it("finds framing, filler, long sentences, long screens and wrong arithmetic", () => {
    const longSentence = `The temperature ${"keeps going up and up ".repeat(8)}until it passes zero.`;

    expect(
      codesOf(withScreen(1, explanation("In this lesson you'll learn how rises work."))),
    ).toContainEqual([1, "lessonFraming"]);

    expect(
      codesOf(withScreen(1, explanation("It's important to note that a rise goes up."))),
    ).toContainEqual([1, "filler"]);

    expect(codesOf(withScreen(1, explanation(longSentence)))).toContainEqual([1, "readingLevel"]);

    expect(
      codesOf(withScreen(1, explanation("From −3 °C: 3 + 5 = 9, so it's warmer."))),
    ).toContainEqual([1, "arithmetic"]);
  });

  it("rejects options a learner can't tell apart", () => {
    const hook = temperatureGuess();

    const duplicated = { ...hook, options: [...hook.options, { isCorrect: false, text: "2 °c" }] };

    expect(codesOf(withGuess(duplicated), guessPlanned())).toContainEqual([
      GUESS_AT,
      "duplicateOptions",
    ]);
  });

  it("rejects options the screen's data disagrees with, as sensors A to E against options A to D", () => {
    const hook = temperatureGuess();

    const sensors = {
      ...hook,
      options: ["A", "B", "C", "D"].map((text) => ({ isCorrect: text === "C", text })),
      question:
        "Which sensor is the most precise?\n\n| Sensor | mm |\n|---|---:|\n| A | 49,8 |\n| B | 50,4 |\n| C | 50,0 |\n| D | 49,6 |\n| E | 50,1 |",
    };

    expect(codesOf(withGuess(sensors), guessPlanned())).toStrictEqual([[GUESS_AT, "optionData"]]);
  });

  it("sends a typed answer to the fix pass unless the lesson's learners' exams ask written answers", () => {
    const typed = withScreen(6, writtenTypedAnswer());

    expect(codesOf(typed)).toStrictEqual([[6, "screenKind"]]);

    expect(check(typed).problems[0]?.problem).toBe(
      "Planned as check but written as typedAnswer; write it as check or mathCheck.",
    );

    expect(codesOf(typed, { shortAnswers: true })).toStrictEqual([]);
  });

  it("rejects a typed answer whose sample gives none of the accepted answers", () => {
    const contradicting = {
      ...writtenTypedAnswer(),
      acceptedAnswers: ["2 °C", "2 degrees"],
      sampleAnswer: "It ends at 3 °C.",
    };

    expect(codesOf(withScreen(6, contradicting), { shortAnswers: true })).toStrictEqual([
      [6, "answerKey"],
    ]);
  });

  it("rejects Markdown the player shows as marks and text a writer left unfinished", () => {
    const split = explanation("_The speaker opens the session.\nThe floor is yours._");

    expect(codesOf(withScreen(4, split))).toStrictEqual([
      [4, "markdown"],
      [4, "markdown"],
    ]);

    expect(codesOf(withScreen(4, explanation("[Insert an example here]")))).toStrictEqual([
      [4, "placeholder"],
    ]);

    const lesson = writtenTemperatureLesson();

    expect(codesOf({ ...lesson, summary: hubMap(["A rise moves up.", "## Recap"]) })).toStrictEqual(
      [
        [null, "markdown"],
        [null, "markdown"],
      ],
    );
  });

  it("checks the prose learners read in an activity and a math check's wrong-answer reasons", () => {
    const flawed =
      "It's worth noting that it reads 10<sup>-5</sup> °C, about [insert value] of a degree.";

    const long =
      "At seven in the morning the thermometer on the wall outside the kitchen window shows three degrees below zero, and by noon the bright winter sun has slowly warmed the air by eight more degrees.";

    const lesson = writtenTemperatureLesson();
    const [mathCheck, activity] = [lesson.screens[3], lesson.screens[5]];

    if (mathCheck?.kind !== "mathCheck" || activity?.kind !== "activity") {
      throw new Error("Screen 4 is a math check and screen 6 an activity.");
    }

    const content: { check: object } = JSON.parse(activity.content);

    const inActivity = (patch: object) =>
      codesOf(withScreen(5, { ...activity, content: JSON.stringify({ ...content, ...patch }) }));

    const flaws = ["markdown", "placeholder", "filler"].map((code) => [5, code]);

    expect(inActivity({ prompt: flawed })).toStrictEqual(flaws);
    expect(inActivity({ check: { ...content.check, question: flawed } })).toStrictEqual(flaws);
    expect(inActivity({ check: { ...content.check, explanation: flawed } })).toStrictEqual(flaws);
    expect(inActivity({ prompt: long })).toStrictEqual([[5, "readingLevel"]]);

    const [mistake, ...others] = mathCheck.math.commonMistakes;

    const reasoned = (reason: string) =>
      codesOf(
        withScreen(3, {
          ...mathCheck,
          math: { ...mathCheck.math, commonMistakes: [{ ...mistake!, reason }, ...others] },
        }),
      );

    expect(reasoned(flawed)).toStrictEqual(
      expect.arrayContaining(["markdown", "placeholder", "filler"].map((code) => [3, code])),
    );

    expect(reasoned(long)).toStrictEqual([[3, "readingLevel"]]);
  });

  it("reads each summary label as the plain text every player draws it as", () => {
    const lesson = writtenTemperatureLesson();

    const labeled = (label: string) =>
      codesOf({
        ...lesson,
        summary: { ideas: [{ label, text: "A rise moves up the thermometer." }], shape: "hub" },
      });

    expect(labeled("The $x^2$ rule")).toStrictEqual([[null, "rawMath"]]);
    expect(labeled("The 10^{-5} scale")).toStrictEqual([[null, "rawMath"]]);
    expect(labeled("10<sup>-5</sup> scale")).toStrictEqual([[null, "markdown"]]);
    expect(labeled("The **rise** rule")).toStrictEqual([[null, "markdown"]]);
    expect(labeled("The [insert name] rule")).toStrictEqual([[null, "placeholder"]]);
    expect(labeled("In this lesson: rises")).toStrictEqual([[null, "lessonFraming"]]);
    expect(labeled("It's worth noting: rises")).toStrictEqual([[null, "filler"]]);
    expect(labeled("The $5 sensor")).toStrictEqual([]);
  });

  it("rejects LaTeX the player would show as raw text", () => {
    const priced = explanation("A sensor costs $5 and measures gaps of 7.02 × 10^{-5} m.");
    const wrapped = explanation(String.raw`It measures $7.02 \times 10^{-5}$ m.`);

    expect(codesOf(withScreen(4, priced))).toStrictEqual([[4, "rawMath"]]);
    expect(codesOf(withScreen(4, wrapped))).toStrictEqual([]);
  });

  it("reads no math as money, and every price in a table's cells", () => {
    const priced = explanation("The deposit is $5.00.\nIt grows by $10^{3}$ in a decade.");

    const table = explanation(
      ["| Price | Formula |", "|---|---|", "| $5 | $x$ |", "| $10.00 | $y$ |"].join("\n"),
    );

    expect(codesOf(withScreen(4, priced))).toStrictEqual([]);
    expect(codesOf(withScreen(4, table))).toStrictEqual([[4, "moneyFormat"]]);
  });

  it("rejects a guess's reveal that points at an option by its place", () => {
    const hook = temperatureGuess();

    const byPlace = { ...hook, reveal: "The right answer is the second." };

    expect(codesOf(withGuess(byPlace), guessPlanned())).toStrictEqual([
      [GUESS_AT, "optionPosition"],
    ]);
  });

  it("rejects a check that asks an earlier check's question with other numbers", () => {
    const application = writtenTemperatureLesson().screens[7];

    if (application?.kind !== "check") {
      throw new Error("Screen 8 is a check.");
    }

    const repeated = {
      ...application,
      context: null,
      question:
        "At 6 am it was −8 °C. By noon it warmed up 11 degrees. What's the temperature now?",
    };

    expect(codesOf(withScreen(7, repeated))).toStrictEqual([[7, "repeatedQuestion"]]);
  });

  it("keeps the summary card's ideas distinct, and leaves their length to the writer", () => {
    const lesson = writtenTemperatureLesson();

    expect(
      codesOf({ ...lesson, summary: hubMap(["A rise moves up.", "A rise moves up."]) }),
    ).toContainEqual([null, "summary"]);

    expect(codesOf({ ...lesson, summary: hubMap(["One. Two. Three."]) })).not.toContainEqual([
      null,
      "summary",
    ]);

    expect(codesOf({ ...lesson, summary: hubMap([]) })).toContainEqual([null, "summary"]);
  });

  it("opens every lesson with a scene and writes a guess only where the plan puts one", () => {
    const openingGuess = withScreen(0, temperatureGuess());
    const sceneKind: [number, string] = [0, "screenKind"];
    const guessKind: [number, string] = [GUESS_AT, "screenKind"];
    const sceneAsGuess = withGuess(writtenTemperatureLesson().screens[0]!);

    expect(codesOf(openingGuess)).toContainEqual(sceneKind);
    expect(codesOf(openingGuess, INTERMEDIATE)).toContainEqual(sceneKind);
    expect(codesOf(openingGuess, { ...guessPlanned(), ...INTERMEDIATE })).toContainEqual(sceneKind);
    expect(codesOf(withGuess(temperatureGuess()), guessPlanned())).toStrictEqual([]);
    expect(codesOf(sceneAsGuess, guessPlanned())).toContainEqual(guessKind);
    expect(codesOf(writtenTemperatureLesson())).not.toContainEqual(sceneKind);
  });

  it("lets two named ideas share a sentence, as two things with the same trait", () => {
    const lesson = writtenTemperatureLesson();

    const summary = {
      ideas: [
        { label: "Solid", text: "It keeps a fixed volume." },
        { label: "Liquid", text: "It keeps a fixed volume." },
      ],
      shape: "hub" as const,
    };

    expect(codesOf({ ...lesson, summary })).not.toContainEqual([null, "summary"]);
  });

  it("keeps two ideas that differ only in accents, as a grandmother and a grandfather", () => {
    const lesson = writtenTemperatureLesson();

    const summary = {
      ideas: [
        { label: "Avó", text: "Mora no interior." },
        { label: "Avô", text: "Mora no interior." },
      ],
      shape: "hub" as const,
    };

    expect(codesOf({ ...lesson, summary })).not.toContainEqual([null, "summary"]);
  });
});

describe(toReviewedLesson, () => {
  it("shows the review the ranges practice draws a math check's new numbers from", () => {
    const lesson = writtenTemperatureLesson();
    const mathCheck = lesson.screens[3];

    if (mathCheck?.kind !== "mathCheck") {
      throw new Error("Screen 4 is a calculation.");
    }

    const reviewed = toReviewedLesson({ lesson, screens: check(lesson).screens });

    expect(reviewed.screens[3]?.content).toMatchObject({ newNumbers: mathCheck.math.variables });
    expect(reviewed.screens[0]?.content).not.toHaveProperty("newNumbers");
  });
});

describe(checkScreenText, () => {
  it("reads a code block as code, never as sentences, sums or marks", () => {
    const text = [
      "A função devolve zero quando a lista está vazia:",
      "```python",
      "# 2 + 2 = 5 é só um comentário",
      "total = soma(*valores, **opcoes) if valores and len(valores) > 0 and valores[0] is not None and valores[-1] is not None and pronto else 0",
      "```",
      "Com uma lista vazia, ela mostra 0.",
    ].join("\n");

    expect(
      checkScreenText({ language: "pt", level: "beginner", screen: explanation(text) }),
    ).toStrictEqual([]);
  });

  it("checks one screen on its own in the lesson's language", () => {
    expect(
      checkScreenText({
        language: "pt",
        level: "beginner",
        screen: explanation("Nesta lição, 2 + 2 = 5."),
      }),
    ).toHaveLength(2);

    expect(
      checkScreenText({ language: "pt", level: "beginner", screen: explanation("Suba 2 graus.") }),
    ).toStrictEqual([]);
  });
});

describe("charts of real figures", () => {
  const text = "Most adults read, but how many depends on the region.";

  it("holds back a chart that names the census without a table behind it", () => {
    const cited = {
      ...explanation(text),
      visual: {
        axisStart: null,
        categories: ["North", "Northeast"],
        categoryLabel: "Region",
        chart: "bar",
        kind: "chart",
        series: [{ name: "Illiteracy", values: [11.7, 2.9] }],
        source: "IBGE, Censo Demográfico 2022",
        title: "Illiteracy by region",
        unit: "%",
        valueLabel: "Illiteracy rate",
      },
    } as WrittenScreen;

    expect(check(withScreen(4, cited)).problems).toContainEqual({
      code: "visualData",
      problem: expect.stringContaining('names a source ("IBGE, Censo Demográfico 2022")'),
      screen: 4,
    });
  });

  it("draws a chart picked from DATA with the table's figures, and records the table's source", () => {
    const table = censoLiteracyTable();
    const lesson = withScreen(4, { ...explanation(text), visual: regionLiteracyChart() });
    const checked = check(lesson, { data: [table] });

    expect(checked.problems.filter((problem) => problem.code === "visualData")).toStrictEqual([]);

    expect(checked.screens[4]).toMatchObject({
      content: {
        visual: {
          series: [{ values: [91.84, 85.79, 96.55] }],
          source: "IBGE, Censo Demográfico 2022",
          sourceUrl: table.url,
        },
      },
      ok: true,
      sources: [{ contentHash: table.sourceHash, sourceId: table.sourceId }],
    });

    expect(codesOf(lesson)).toContainEqual([4, "visualData"]);
  });
});
