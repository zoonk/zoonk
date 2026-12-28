import { type LessonSpec } from "@zoonk/ai/tasks/lesson-spec/lesson-spec-rules";
import {
  type LessonMap,
  type WrittenLesson,
  type WrittenScreen,
} from "@zoonk/ai/tasks/lesson-writer/written-lesson-schema";
import { type DrawnScreen, drawScreen } from "../drawn-screens";
import { temperatureActivity } from "./temperature-activity";

export function drawnScreen(screen: WrittenScreen): DrawnScreen {
  return drawScreen({ screen, tables: [] }).screen;
}

export function temperatureSpec(): LessonSpec {
  return {
    canDo: "Work out a temperature after it rises across zero",
    description: "Add a rise to a temperature below zero, the way thermometers do.",
    estimatedMinutes: 4,
    screens: [
      {
        activityTemplate: null,
        brief:
          "At dawn the window thermometer shows −3 °C, and the forecast says 5 degrees warmer by noon. Where will the mark end up?",
        kind: "hook",
        skills: [],
        visual: "A window thermometer at dawn reading −3 °C.",
        visualKind: "picture",
      },
      {
        activityTemplate: null,
        brief: "A rise moves up the thermometer, even below zero.",
        kind: "explanation",
        skills: [0],
        visual: "A thermometer from −5 °C to 5 °C with an arrow going up.",
        visualKind: "picture",
      },
      {
        activityTemplate: null,
        brief: "From −3 °C, rise 5 degrees.",
        kind: "workedExample",
        skills: [0],
        visual: null,
        visualKind: "none",
      },
      {
        activityTemplate: null,
        brief: "Calculate a rise from −4 °C.",
        kind: "check",
        skills: [0],
        visual: null,
        visualKind: "none",
      },
      {
        activityTemplate: null,
        brief: "Zero is just a mark on the way up.",
        kind: "explanation",
        skills: [0],
        visual: null,
        visualKind: "none",
      },
      {
        activityTemplate: "formulaModel",
        brief: "Move the dot from −3 °C.",
        kind: "activity",
        skills: [0],
        visual: null,
        visualKind: "template",
      },
      {
        activityTemplate: null,
        brief: "Explain why −3 + 5 is 2.",
        kind: "check",
        skills: [0],
        visual: null,
        visualKind: "none",
      },
      {
        activityTemplate: null,
        brief: "A winter morning in Chicago.",
        kind: "application",
        skills: [0],
        visual: null,
        visualKind: "none",
      },
    ],
    skills: [
      {
        description: "A rise adds to the temperature, even when it starts below zero.",
        example: "−3 °C plus a 5 degree rise is 2 °C.",
        hard: true,
        name: "Add a rise to a temperature below zero",
        topic: "Temperature changes",
        useCase: "Reading a weather forecast.",
      },
    ],
    title: "Temperature changes across zero",
  };
}

/** A hub map, each idea labeled by its first words. */
export function hubMap(ideas: readonly string[]): LessonMap {
  return {
    ideas: ideas.map((text) => ({ label: text.split(" ").slice(0, 3).join(" "), text })),
    shape: "hub",
  };
}

/** A guess about the rise, for the screen the plan gives the guess. */
export function temperatureGuess(): Extract<WrittenScreen, { kind: "hookGuess" }> {
  return {
    image: null,
    kind: "hookGuess",
    options: [
      { isCorrect: true, text: "2 °C" },
      { isCorrect: false, text: "8 °C" },
      { isCorrect: false, text: "−8 °C" },
    ],
    question: "It's −3 °C at dawn and it warms up 5 degrees. What does the thermometer show?",
    reveal: "It shows 2 °C. Guessing first helps you remember the rule.",
    visual: null,
  };
}

export function writtenTemperatureLesson(): WrittenLesson {
  return {
    screens: [
      {
        image: {
          alt: "A window thermometer at dawn, its mark at −3 °C.",
          prompt: "A window thermometer at dawn reading −3 °C.",
        },
        kind: "hookText",
        text: "It's −3 °C at dawn, and by noon the air is 5 degrees warmer. Where does the thermometer's mark end up?",
        visual: null,
      },
      {
        ...explanation(
          "A rise always moves **up** the thermometer. From −3 °C, going up 3 degrees takes you to zero.",
        ),
        everydayExample: "When you owe a friend 3 and earn 8, you pay them back and still keep 5.",
        image: {
          alt: "A thermometer with an arrow going up past zero.",
          prompt: "A thermometer from −5 °C to 5 °C.",
        },
        title: "Up is up, even below zero",
      },
      {
        image: null,
        kind: "workedExample",
        problem: "It's −3 °C and the temperature rises 5 degrees. What's the new temperature?",
        result: "It's 2 °C: two degrees above zero.",
        steps: [
          { math: "-3 + 3 = 0", text: "First climb to zero: that takes 3 degrees." },
          { math: "0 + 2 = 2", text: "Two degrees are left, so keep going up." },
        ],
        title: "From −3 °C, up 5 degrees",
        visual: null,
      },
      {
        basis: { quote: "A rise always moves **up** the thermometer.", screen: 2 },
        context: null,
        correctReason: "You start at {start} °C and move {rise} degrees up.",
        image: null,
        kind: "mathCheck",
        math: {
          answer: 3,
          commonMistakes: [
            {
              expression: "rise - start",
              misconception: "Subtracts the negative start",
              reason: "You took the start away instead of adding the rise to it.",
            },
            {
              expression: "start - rise",
              misconception: "Moves down instead of up",
              reason: "A rise moves up the thermometer, not down.",
            },
          ],
          solution: "start + rise",
          steps: [
            {
              expression: "start + rise",
              text: "Move {rise} degrees up from {start} °C: {result} °C.",
            },
          ],
          tolerance: { kind: "absolute", value: 0 },
          unit: "°C",
          variables: [
            { max: -1, min: -10, name: "start", step: 1, unit: "°C", value: -4 },
            { max: 15, min: 2, name: "rise", step: 1, unit: "°C", value: 7 },
          ],
        },
        question:
          "At 6 am it was {start} °C. By noon it warmed up {rise} degrees. What's the temperature now?",
      },
      {
        ...explanation(
          "Zero is just a mark on the way up. Count the degrees to zero, then the degrees after it.",
        ),
        title: "Zero is a stop, not a wall",
      },
      { content: JSON.stringify(temperatureActivity), kind: "activity", template: "formulaModel" },
      {
        basis: { quote: "First climb to zero: that takes 3 degrees.", screen: 3 },
        context: null,
        image: null,
        kind: "check",
        options: [
          {
            isCorrect: true,
            picture: null,
            reason: "Going up 3 degrees reaches zero, and the last 2 degrees go above it.",
            text: "Three degrees reach zero, and two more go past it",
          },
          {
            isCorrect: false,
            picture: null,
            reason: "Zero doesn't stop a rise: the thermometer keeps going up past it.",
            text: "The rise stops at zero",
          },
          {
            isCorrect: false,
            picture: null,
            reason: "A rise adds degrees to the start; it never takes the start away.",
            text: "You take the 3 away from the 5",
          },
        ],
        question: "Why is −3 °C plus 5 degrees equal to 2 °C?",
        standsAlone: null,
        visual: null,
      },
      {
        basis: null,
        context:
          "It's −6 °C on a winter morning in Chicago, and the forecast says it will warm up 9 degrees.",
        image: null,
        kind: "check",
        options: [
          {
            isCorrect: true,
            picture: null,
            reason: "Six degrees reach zero and three more go above it.",
            text: "3 °C",
          },
          {
            isCorrect: false,
            picture: null,
            reason: "That's what you get by moving down 9 degrees instead of up.",
            text: "−15 °C",
          },
          {
            isCorrect: false,
            picture: null,
            reason: "You added the numbers without their signs: the start is below zero.",
            text: "15 °C",
          },
        ],
        question: "What will the thermometer show?",
        standsAlone: true,
        visual: null,
      },
    ],
    summary: hubMap([
      "A rise moves up the thermometer, even below zero.",
      "Count up to zero first, then the degrees above it.",
    ]),
  };
}

export function explanation(text: string): Extract<WrittenScreen, { kind: "explanation" }> {
  return {
    everydayExample: null,
    explore: null,
    image: null,
    kind: "explanation",
    text,
    title: "Idea",
    visual: null,
  };
}

export function check(question: string, [right, wrong] = ["Yes", "No"]): WrittenScreen {
  return {
    basis: null,
    context: null,
    image: null,
    kind: "check",
    options: [
      { isCorrect: true, picture: null, reason: "Right.", text: right },
      { isCorrect: false, picture: null, reason: "Not quite.", text: wrong },
    ],
    question,
    standsAlone: false,
    visual: null,
  };
}

export function writtenTypedAnswer(): Extract<WrittenScreen, { kind: "typedAnswer" }> {
  return {
    acceptedAnswers: ["2", "2 °C"],
    basis: { quote: "Count the degrees to zero, then the degrees after it.", screen: 5 },
    context: null,
    keyPoints: ["The final temperature is 2 °C"],
    kind: "typedAnswer",
    question: "It warms up 5 degrees from −3 °C. What is the final temperature in °C?",
    sampleAnswer: "2 °C",
    visual: null,
  };
}
