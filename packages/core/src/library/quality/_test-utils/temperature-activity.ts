export const temperatureActivity = {
  check: {
    answer: 5,
    explanation: "−3 + 8 = 5, so it's 5 °C at noon.",
    inputs: [{ name: "rise", value: 8 }],
    kind: "numeric",
    question: "What's the temperature at noon?",
    tolerance: { kind: "absolute", value: 0.01 },
    unit: "°C",
  },
  fields: {
    outputs: [{ formula: "-3 + rise", id: "noon", label: "At noon", unit: "°C" }],
    variables: [{ initial: 0, label: "Rise", max: 10, min: 0, name: "rise", step: 1, unit: "°C" }],
  },
  practice: {
    bridge: {
      text: "The morning starts below zero. Track the rise to see where the temperature ends up.",
      title: "Try a change in temperature",
    },
    hints: [
      { text: "Move the rise to the right." },
      { text: "Count the degrees up to zero first." },
    ],
  },
  prompt: "Warm it up to 5 °C.",
};
