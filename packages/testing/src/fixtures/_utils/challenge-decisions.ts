const ONE_WEEK_LATER = {
  label: "One week later",
  panel: {
    metrics: [
      { label: "Version A", value: "3.1%" },
      { label: "Version B", note: "+0.6", value: "3.7%" },
    ],
    note: "9,800 visits per version · 8 days of testing",
  },
};

export function startDecision() {
  return {
    choices: [
      {
        id: "launch",
        next: "launched",
        note: { text: "You decided on one day of data. A gap this small often comes from chance." },
        quality: "weak" as const,
        replies: [{ from: "product", text: "Great, shipping it now!" }],
        text: "Go ahead and launch",
      },
      {
        id: "ask-sample",
        next: "report",
        note: { text: "You asked if there was enough data before deciding." },
        quality: "fair" as const,
        replies: [
          { from: "product", text: "I figured 1,200 each would be enough." },
          { from: "data", text: "That's not many visits for a gap this small." },
        ],
        text: "Have we had enough visits to decide?",
      },
      {
        id: "ask-ai",
        next: "report",
        note: { text: "You checked whether the gap could be chance before deciding." },
        quality: "strong" as const,
        replies: [
          {
            from: "ai",
            text: "With 1,200 visits per version, 3.1% vs. 3.4% could be pure chance (p ≈ 0.6). We need a lot more visits.",
          },
          { from: "data", text: "Agreed. I'd wait a full week so we catch a weekend too." },
        ],
        text: "Ask the AI to check if the difference is real",
      },
    ],
    id: "start",
    messages: [{ from: "product", text: "B won! 3.4% vs. 3.1%. Can I launch it today?" }],
    prompt: "What do you do?",
  };
}

export function launchedDecision() {
  return {
    choices: [
      {
        id: "roll-back",
        next: "result",
        note: { text: "You went back to testing when the data was thin." },
        quality: "strong" as const,
        replies: [{ from: "product", text: "Fine, one more week." }],
        text: "Roll it back and keep testing",
        timeJump: ONE_WEEK_LATER,
      },
      {
        id: "keep-live",
        next: "too-early",
        note: { text: "One day of data can't tell a real gain from chance." },
        quality: "weak" as const,
        replies: [],
        text: "Keep it live",
      },
    ],
    id: "launched",
    messages: [{ from: "data", text: "Wait, the test ran for one day. Are we sure?" }],
    prompt: "{{data}} has doubts. What now?",
  };
}

export function reportDecision() {
  return {
    choices: [
      {
        id: "explain-p",
        next: "result",
        note: {
          example:
            "“If the two buttons were the same, a gap like this would show up all the time.”",
          text: "You explained it to {{product}} with “p-value.” Not everyone is a data person.",
        },
        quality: "fair" as const,
        replies: [{ from: "product", text: "I have no idea what that means, but OK." }],
        text: "The p-value is 0.6, so it isn't significant.",
        timeJump: ONE_WEEK_LATER,
      },
      {
        id: "explain-plain",
        next: "result",
        note: { text: "You explained the risk in plain words." },
        quality: "strong" as const,
        replies: [{ from: "product", text: "Makes sense. One more week, then." }],
        text: "A gap this small shows up by chance all the time. One more week will tell us.",
        timeJump: ONE_WEEK_LATER,
      },
      {
        id: "launch-anyway",
        next: "too-early",
        note: { text: "You launched even though the gap could be chance." },
        quality: "weak" as const,
        replies: [],
        text: "Let's just launch and see.",
      },
    ],
    id: "report",
    messages: [{ from: "product", text: "So what do I tell the team at 3 pm?" }],
    prompt: "What do you tell {{product}}?",
  };
}

export function resultDecision() {
  return {
    choices: [
      {
        id: "ship",
        next: "shipped",
        note: { text: "You waited for enough data, then decided." },
        quality: "strong" as const,
        replies: [],
        text: "Launch B for everyone",
      },
      {
        id: "wait-more",
        next: "too-late",
        note: { text: "The evidence was already strong. Waiting longer only delayed the gain." },
        quality: "fair" as const,
        replies: [],
        text: "Wait another week",
      },
    ],
    id: "result",
    messages: [
      {
        from: "ai",
        text: "If the buttons were the same, a gap like this would show up in only 2 of every 100 tests (p ≈ 0.02).",
      },
    ],
    prompt: "Now what?",
  };
}
