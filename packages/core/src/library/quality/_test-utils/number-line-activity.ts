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
  practice: {
    bridge: {
      text: "The morning starts below zero. Track the rise to see where the temperature ends up.",
      title: "Try a change in temperature",
    },
    hints: [
      { text: "Drag the dot to the right." },
      { text: "Count the degrees up to zero first." },
    ],
  },
  prompt: "At 7 am it's −3 °C. By noon it's 8 degrees warmer.",
};
