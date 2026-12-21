import { type StoreSample } from "../../store-examples";

export const en: StoreSample = {
  algebra: {
    goal: "learn algebra",
    lessons: ["What is a variable?", "Solve for x", "Check your solution"],
    title: "Algebra basics",
  },
  chart: {
    day: "Day",
    days: ["Fri", "Sat", "Sun"],
    question: "By what percent did ticket sales rise from Saturday to Sunday?",
    reason: "100 more tickets ÷ 400 on Saturday = 25%.",
    subject: "Percent change",
    topic: "Weekend sales",
    value: "Tickets sold",
  },
  earth: {
    goal: "study Earth’s layers",
    labels: ["Crust", "Mantle", "Core", "Atmosphere"],
    prompt: "Name the layers of Earth.",
    title: "Inside Earth",
  },
  language: {
    goal: "speak Spanish",
    lessons: ["Hail a taxi", "Give directions", "Ask about the fare"],
    title: "Getting around in Spanish",
  },
  music: {
    explanation: "E moved down to E♭. C and G stayed put.",
    prompt: "Change one note to turn C major into C minor.",
    title: "Major and minor",
  },
  sql: {
    explanation: "WHERE keeps just the orders over $50.",
    prompt: "Which orders are over $50?",
  },
  turns: [
    {
      answer: "Each line stands for a shared pair of electrons. **Two pairs make a double bond.**",
      question: "Why are the lines doubled?",
    },
    {
      answer: "Four. **Two with each oxygen atom.**",
      question: "How many bonds does carbon form?",
    },
  ],
};
