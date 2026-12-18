/** The A/B test case's decisions, as the stored challenge became them. */

export function startBeat() {
  return {
    id: "start",
    messages: [{ from: "product", text: "B won! 3.4% vs. 3.1%. Can I launch it today?" }],
    moves: [
      {
        id: "launch",
        label: "Go ahead and launch",
        notes: [
          {
            kind: "improve" as const,
            skill: "significance",
            text: "You decided on one day of data. A gap this small often comes from chance.",
          },
        ],
        ops: [
          { amount: "min(20, 100 - meter1)", op: "add" as const, quantity: "meter1" },
          { amount: "min(10, 100 - meter2)", op: "add" as const, quantity: "meter2" },
          { beat: "launched", op: "goto" as const },
        ],
        quality: "weak" as const,
        replies: [{ from: "product", text: "Great, shipping it now!" }],
      },
      {
        id: "ask-sample",
        label: "Have we had enough visits to decide?",
        notes: [
          {
            kind: "good" as const,
            skill: "sample",
            text: "You asked if there was enough data before deciding.",
          },
        ],
        ops: [
          { amount: "max(-10, -meter1)", op: "add" as const, quantity: "meter1" },
          { amount: "max(-10, -meter2)", op: "add" as const, quantity: "meter2" },
          { beat: "report", op: "goto" as const },
        ],
        quality: "fair" as const,
        replies: [
          { from: "product", text: "I figured 1,200 each would be enough." },
          { from: "data", text: "That's not many visits for a gap this small." },
        ],
      },
      {
        id: "ask-ai",
        label: "Ask the AI to check if the difference is real",
        notes: [
          {
            kind: "good" as const,
            skill: "significance",
            text: "You checked whether the gap could be chance before deciding.",
          },
        ],
        ops: [
          { amount: "max(-30, -meter1)", op: "add" as const, quantity: "meter1" },
          { amount: "max(-10, -meter2)", op: "add" as const, quantity: "meter2" },
          { beat: "report", op: "goto" as const },
        ],
        quality: "strong" as const,
        replies: [
          {
            from: "ai",
            text: "With 1,200 visits per version, 3.1% vs. 3.4% could be pure chance (p ≈ 0.6). We need a lot more visits.",
          },
          { from: "data", text: "Agreed. I'd wait a full week so we catch a weekend too." },
        ],
      },
    ],
    prompt: "What do you do?",
  };
}

export function launchedBeat() {
  return {
    id: "launched",
    messages: [{ from: "data", text: "Wait, the test ran for one day. Are we sure?" }],
    moves: [
      {
        id: "roll-back",
        label: "Roll it back and keep testing",
        notes: [
          {
            kind: "good" as const,
            skill: "sample",
            text: "You went back to testing when the data was thin.",
          },
        ],
        ops: [
          { amount: "max(-20, -meter1)", op: "add" as const, quantity: "meter1" },
          { beat: "result", op: "goto" as const },
        ],
        quality: "strong" as const,
        replies: [{ from: "product", text: "Fine, one more week." }],
        timeJump: {
          label: "One week later",
          panel: {
            metrics: [
              { label: "Version A", value: "3.1%" },
              { label: "Version B", note: "+0.6", value: "3.7%" },
            ],
            note: "9,800 visits per version · 8 days of testing",
          },
        },
      },
      {
        id: "keep-live",
        label: "Keep it live",
        notes: [
          {
            kind: "improve" as const,
            skill: "sample",
            text: "One day of data can't tell a real gain from chance.",
          },
        ],
        ops: [
          { amount: "min(20, 100 - meter1)", op: "add" as const, quantity: "meter1" },
          { op: "end" as const, outcome: "too-early" },
        ],
        quality: "weak" as const,
        replies: [],
      },
    ],
    prompt: "{{data}} has doubts. What now?",
  };
}

export function reportBeat() {
  return {
    id: "report",
    messages: [{ from: "product", text: "So what do I tell the team at 3 pm?" }],
    moves: [
      {
        id: "explain-p",
        label: "The p-value is 0.6, so it isn't significant.",
        notes: [
          {
            example:
              "“If the two buttons were the same, a gap like this would show up all the time.”",
            kind: "improve" as const,
            skill: "explaining",
            text: "You explained it to {{product}} with “p-value.” Not everyone is a data person.",
          },
        ],
        ops: [
          { amount: "max(-20, -meter2)", op: "add" as const, quantity: "meter2" },
          { beat: "result", op: "goto" as const },
        ],
        quality: "fair" as const,
        replies: [{ from: "product", text: "I have no idea what that means, but OK." }],
        timeJump: {
          label: "One week later",
          panel: {
            metrics: [
              { label: "Version A", value: "3.1%" },
              { label: "Version B", note: "+0.6", value: "3.7%" },
            ],
            note: "9,800 visits per version · 8 days of testing",
          },
        },
      },
      {
        id: "explain-plain",
        label: "A gap this small shows up by chance all the time. One more week will tell us.",
        notes: [
          {
            kind: "good" as const,
            skill: "explaining",
            text: "You explained the risk in plain words.",
          },
        ],
        ops: [
          { amount: "max(-5, -meter2)", op: "add" as const, quantity: "meter2" },
          { amount: "max(-10, -meter1)", op: "add" as const, quantity: "meter1" },
          { beat: "result", op: "goto" as const },
        ],
        quality: "strong" as const,
        replies: [{ from: "product", text: "Makes sense. One more week, then." }],
        timeJump: {
          label: "One week later",
          panel: {
            metrics: [
              { label: "Version A", value: "3.1%" },
              { label: "Version B", note: "+0.6", value: "3.7%" },
            ],
            note: "9,800 visits per version · 8 days of testing",
          },
        },
      },
      {
        id: "launch-anyway",
        label: "Let's just launch and see.",
        notes: [
          {
            kind: "improve" as const,
            skill: "significance",
            text: "You launched even though the gap could be chance.",
          },
        ],
        ops: [
          { amount: "min(20, 100 - meter1)", op: "add" as const, quantity: "meter1" },
          { op: "end" as const, outcome: "too-early" },
        ],
        quality: "weak" as const,
        replies: [],
      },
    ],
    prompt: "What do you tell {{product}}?",
  };
}

export function resultBeat() {
  return {
    id: "result",
    messages: [
      {
        from: "ai",
        text: "If the buttons were the same, a gap like this would show up in only 2 of every 100 tests (p ≈ 0.02).",
      },
    ],
    moves: [
      {
        id: "ship",
        label: "Launch B for everyone",
        notes: [
          {
            kind: "good" as const,
            skill: "sample",
            text: "You waited for enough data, then decided.",
          },
        ],
        ops: [
          { amount: "max(-20, -meter1)", op: "add" as const, quantity: "meter1" },
          { op: "end" as const, outcome: "shipped" },
        ],
        quality: "strong" as const,
        replies: [],
      },
      {
        id: "wait-more",
        label: "Wait another week",
        notes: [
          {
            kind: "improve" as const,
            skill: "significance",
            text: "The evidence was already strong. Waiting longer only delayed the gain.",
          },
        ],
        ops: [
          { amount: "max(-30, -meter2)", op: "add" as const, quantity: "meter2" },
          { op: "end" as const, outcome: "too-late" },
        ],
        quality: "fair" as const,
        replies: [],
      },
    ],
    prompt: "Now what?",
  };
}
