export const numberLineActivity = {
  check: {
    answer: 5,
    explanation: "−3 + 8 = 5, so it's 5 °C at noon.",
    kind: "numeric",
    question: "What's the temperature at noon?",
    tolerance: { kind: "absolute", value: 0.01 },
    unit: "°C",
  },
  fields: {
    label: "Temperature",
    max: 7,
    min: -5,
    moves: [{ by: 3 }, { by: 5 }],
    start: -3,
    step: 1,
    unit: "°C",
  },
  opening:
    "The morning starts at −3 °C and warms up. Track the rise to see where the temperature ends up.",
  prompt: "Show the rise of 8 degrees.",
};
