import {
  launchedDecision,
  reportDecision,
  resultDecision,
  startDecision,
} from "./_utils/challenge-decisions";

export function challengeCaseFixture() {
  return {
    endings: [
      {
        id: "shipped",
        outcome: "Version B went to everyone: 3.1% → 3.7%, or 19% more purchases per visit.",
      },
      {
        id: "too-early",
        outcome:
          "B went out after one day. A month later, sales look just like before: the early gap was chance.",
      },
      {
        id: "too-late",
        outcome: "B went to everyone a week later than it could have. The gain was real all along.",
      },
    ],
    mission: "Decide whether **version B** of the buy button should go to everyone.",
    nodes: [startDecision(), launchedDecision(), reportDecision(), resultDecision()],
    panels: [
      {
        metrics: [
          { label: "Version A · current", value: "3.1%" },
          { label: "Version B · new", value: "3.4%" },
          { label: "Visits per version", value: "1,200" },
          { label: "Live for", value: "1 day" },
        ],
        title: "Conversion",
      },
    ],
    setting: "Day 3 at Aurora Shop",
    startNodeId: "start",
    team: [
      {
        ai: false,
        expertise: "Knows testing and how much data a decision needs",
        id: "data",
        role: "Data scientist",
      },
      {
        ai: false,
        expertise: "Knows the customers and wants to ship fast",
        id: "product",
        role: "Product manager",
      },
      { ai: true, expertise: "Runs the numbers when asked", id: "ai", role: "AI assistant" },
    ],
    title: "Does button B sell more?",
  };
}

export const CHALLENGE_STRONG_PATH = ["keep-testing", "explain-plain", "ship"];

export const CHALLENGE_WEAK_PATH = ["launch", "keep-live"];
