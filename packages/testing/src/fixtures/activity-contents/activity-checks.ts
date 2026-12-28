const NUMERIC_TOLERANCE = 0.01;

export function explained(explanation: string) {
  return { explanation, kind: "interaction" as const };
}

export const citedData = {
  source: { publisher: "NOAA", title: "Mauna Loa CO₂ record", year: 2024 },
};

export const exampleData = { isExample: true } as const;

/** A bridge and hints that fit any tool, for a test about practice itself. */
export const samplePractice = {
  bridge: {
    text: "Here’s a case like the one you just read. Try it before you see how it ends.",
    title: "Now you try",
  },
  hints: [{ text: "Start with the part you know." }, { text: "Compare it with the example." }],
};

/** Give every option a value when the template computes a number the options stand for. */
export function choiceCheck(question: string, options: [string, boolean, number?][]) {
  return {
    kind: "choice" as const,
    options: options.map(([text, isCorrect, value], index) => ({
      id: `o${index}`,
      isCorrect,
      reason: `Because of ${text}.`,
      text,
      ...(value === undefined ? {} : { value }),
    })),
    question,
  };
}

/** A choice check whose options each say why, for the fixtures people see. */
export function reasonedChoice(
  question: string,
  options: { isCorrect: boolean; reason: string; text: string; value?: number }[],
) {
  return {
    kind: "choice" as const,
    options: options.map((option, index) => ({ id: `o${index}`, ...option })),
    question,
  };
}

export function numericCheck<TExtra extends object>(answer: number, extra?: TExtra) {
  return {
    answer,
    explanation: "Worked out by code.",
    kind: "numeric" as const,
    question: "What is the value?",
    tolerance: { kind: "absolute" as const, value: NUMERIC_TOLERANCE },
    ...extra,
  };
}
