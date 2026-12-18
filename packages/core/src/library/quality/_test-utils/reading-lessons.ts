import {
  type WrittenLesson,
  type WrittenScreen,
} from "@zoonk/ai/tasks/lesson-writer/written-lesson-schema";
import { writtenTemperatureLesson } from "./written-lessons";

/** The number-line activity's screen as the first write leaves it: a check, until its activity is written. */
export function temperatureActivityStandIn(): Extract<WrittenScreen, { kind: "check" }> {
  return {
    basis: { quote: "Count the degrees to zero, then the degrees after it.", screen: 5 },
    context: null,
    image: null,
    kind: "check",
    options: [
      {
        isCorrect: true,
        picture: null,
        reason: "Three degrees reach zero, and the other five go above it.",
        text: "5 °C",
      },
      {
        isCorrect: false,
        picture: null,
        reason: "That moves 8 degrees down; a rise moves up.",
        text: "−11 °C",
      },
      {
        isCorrect: false,
        picture: null,
        reason: "The dot starts below zero, so 3 of the 8 degrees only bring it back to zero.",
        text: "11 °C",
      },
    ],
    question: "A dot on a number line starts at −3 °C and moves 8 degrees up. Where does it stop?",
    standsAlone: true,
    visual: null,
  };
}

/** The lesson as its first write publishes it, before its instruments are written. */
export function readingTemperatureLesson(): WrittenLesson {
  const lesson = writtenTemperatureLesson();

  return {
    ...lesson,
    screens: lesson.screens.map((screen) =>
      screen.kind === "activity" ? temperatureActivityStandIn() : screen,
    ),
  };
}
