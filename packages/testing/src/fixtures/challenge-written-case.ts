import { challengeCaseFixture } from "./challenge-contents";

type PanelFixture = {
  metrics: { label: string; note?: string; value: string }[];
  note?: string;
  title?: string;
};

function writtenPanel(panel: PanelFixture) {
  return {
    metrics: panel.metrics.map((metric) => ({
      label: metric.label,
      note: metric.note ?? null,
      value: metric.value,
    })),
    note: panel.note ?? null,
    title: panel.title ?? null,
  };
}

type FixtureChoice = {
  note: { example?: string; text: string };
  timeJump?: { label: string; panel: PanelFixture };
};

function writtenChoice<TChoice extends FixtureChoice>({ note, timeJump, ...choice }: TChoice) {
  return {
    ...choice,
    effects: [],
    notes: [
      { example: note.example ?? null, kind: "improve" as const, skill: "sample", text: note.text },
    ],
    timeJump: timeJump ? { label: timeJump.label, panel: writtenPanel(timeJump.panel) } : null,
  };
}

export function writtenChallengeCaseFixture() {
  const content = challengeCaseFixture();

  return {
    ...content,
    deadline: null,
    meters: [],
    nodes: content.nodes.map((node) => ({
      ...node,
      choices: node.choices.map((choice) => writtenChoice(choice)),
      visual: null,
    })),
    panels: content.panels.map((panel) => writtenPanel(panel)),
    skills: [
      { id: "sample", name: "Sample size", practice: "Ask how many people a number comes from." },
    ],
    summary: [
      "A gap between two versions can be chance when few people saw them.",
      "Explain a test result in plain words to people who aren't data people.",
    ],
  };
}

export function challengePlotFixture() {
  return {
    drawnFrom: null,
    kind: "plot" as const,
    references: [{ label: "Control limit", y: 40 }],
    series: [
      {
        mark: "lineWithPoints" as const,
        name: "Scan A",
        points: [
          { label: null, x: 10, y: 27 },
          { label: "Valley", x: 11, y: 25 },
          { label: null, x: 20, y: 30 },
        ],
      },
    ],
    source: null,
    sourceUrl: null,
    title: "Pressure over time",
    xLabel: "Time",
    xUnit: "s",
    yLabel: "Pressure",
    yUnit: "kPa",
  };
}
