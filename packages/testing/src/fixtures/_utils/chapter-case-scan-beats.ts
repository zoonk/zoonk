import { DETECTOR_SCAN_PLOT, FINE_SCAN_PLOT } from "../plot-visuals";

export function startScanBeat() {
  return {
    id: "start",
    messages: [
      {
        from: "lead",
        text: "Scan's done. We get one night of beam, so the detector stays in one spot.",
      },
      { from: "postdoc", text: "C has the highest count. I'd park it there and go home." },
    ],
    moves: [
      {
        id: "park-c",
        label: "Park it at C, where the count peaks",
        notes: [
          {
            kind: "improve" as const,
            skill: "reading",
            text: "Five points 1 mm apart can't show where the real peak is.",
          },
        ],
        ops: [
          { amount: "max(-20, -meter2)", op: "add" as const, quantity: "meter2" },
          { beat: "fine", op: "goto" as const },
        ],
        quality: "weak" as const,
        replies: [
          { from: "lead", text: "Before we lock it at C, let the AI scan finer between B and D." },
        ],
      },
      {
        id: "fine-scan",
        label: "Scan again in finer steps from B to D",
        notes: [
          {
            kind: "good" as const,
            skill: "reading",
            text: "You checked between the points before trusting the highest one.",
          },
        ],
        ops: [
          { amount: "max(-10, -meter1)", op: "add" as const, quantity: "meter1" },
          { amount: "min(20, 100 - meter2)", op: "add" as const, quantity: "meter2" },
          { beat: "fine", op: "goto" as const },
        ],
        quality: "strong" as const,
        replies: [{ from: "ai", text: "Done. Here's the finer scan between B and D." }],
      },
      {
        id: "park-a",
        label: "Park it at A, where the noise is lowest",
        notes: [
          {
            kind: "improve" as const,
            skill: "reading",
            text: "A has the lowest count on the chart, so it gives the weakest signal.",
          },
        ],
        ops: [
          { amount: "max(-30, -meter2)", op: "add" as const, quantity: "meter2" },
          { beat: "fine", op: "goto" as const },
        ],
        quality: "weak" as const,
        replies: [
          {
            from: "lead",
            text: "A is our weakest spot. Let the AI scan finer between B and D first.",
          },
        ],
      },
    ],
    prompt: "Where do you put the detector for the night?",
    visual: DETECTOR_SCAN_PLOT,
  };
}

export function fineScanBeat() {
  return {
    id: "fine",
    messages: [{ from: "lead", text: "We need at least 960 counts a second for a clean run." }],
    moves: [
      {
        id: "park-peak",
        label: "Park it at the new peak, at 2.5 mm",
        notes: [
          {
            kind: "good" as const,
            skill: "reading",
            text: "You read the peak off the finer scan, not the coarse one.",
          },
        ],
        ops: [
          { amount: "min(20, 100 - meter2)", op: "add" as const, quantity: "meter2" },
          { op: "end" as const, outcome: "clean-run" },
        ],
        quality: "strong" as const,
        replies: [{ from: "lead", text: "2.5 mm it is. Good catch." }],
      },
      {
        id: "park-c-anyway",
        label: "Stay with C at 3 mm",
        notes: [
          {
            kind: "improve" as const,
            skill: "reading",
            text: "The finer scan peaks at 2.5 mm, and C falls under the count you needed.",
          },
        ],
        ops: [
          { amount: "max(-10, -meter2)", op: "add" as const, quantity: "meter2" },
          { op: "end" as const, outcome: "missed-peak" },
        ],
        quality: "fair" as const,
        replies: [],
      },
    ],
    prompt: "Where does the detector go?",
    visual: FINE_SCAN_PLOT,
  };
}
