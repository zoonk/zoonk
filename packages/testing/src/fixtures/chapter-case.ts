import { launchedBeat, reportBeat, resultBeat, startBeat } from "./_utils/chapter-case-beats";
import { fineScanBeat, startScanBeat } from "./_utils/chapter-case-scan-beats";

/** The A/B test case a stored challenge became: the case every case test plays. */
export function chapterCaseFixture() {
  return {
    beats: [startBeat(), launchedBeat(), reportBeat(), resultBeat()],
    deadline: "Meeting with {{product}} today at 3 pm",
    meters: [
      { goodWhen: "low" as const, id: "meter1", label: "Risk of a wrong call", start: 70 },
      { goodWhen: "high" as const, id: "meter2", label: "{{product}}'s patience", start: 80 },
    ],
    mission: "Decide whether **version B** of the buy button should go to everyone.",
    outcomes: [
      {
        id: "shipped",
        text: "Version B went to everyone: 3.1% → 3.7%, or 19% more purchases per visit.",
      },
      {
        id: "too-early",
        text: "B went out after one day. A month later, sales look just like before: the early gap was chance.",
      },
      {
        id: "too-late",
        text: "B went to everyone a week later than it could have. The gain was real all along.",
      },
    ],
    panels: [
      {
        metrics: [
          { label: "Version A · current", value: "3.1%" },
          { label: "Version B · new", value: "3.4%" },
        ],
        note: "Conversion · 1,200 visits per version · live for 1 day",
      },
    ],
    setting: "Day 3 at Aurora Shop",
    skills: [
      {
        id: "sample",
        name: "Sample size",
        practice: "Before deciding, ask how many people each number comes from.",
      },
      {
        id: "significance",
        name: "Significance",
        practice: "Ask whether a gap this size could show up by chance, and check before you act.",
      },
      {
        id: "explaining",
        name: "Explaining data",
        practice: "Explain a test result to someone who isn't a data person, in one sentence.",
      },
    ],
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
    variant: "work" as const,
  };
}

/** A case whose decisions read a chart. */
export function chapterCaseChartFixture() {
  return {
    beats: [startScanBeat(), fineScanBeat()],
    meters: [
      { goodWhen: "high" as const, id: "meter1", label: "Beam time left", start: 90 },
      { goodWhen: "high" as const, id: "meter2", label: "Signal quality", start: 50 },
    ],
    mission: "Pick **one spot** for the detector so tonight's run gets the strongest signal.",
    outcomes: [
      { id: "clean-run", text: "The run hit 990 counts a second all night: a clean data set." },
      {
        id: "missed-peak",
        text: "The detector sat off the peak. The night's data came out too thin to publish.",
      },
    ],
    panels: [],
    setting: "Beamline 4, 6 pm",
    skills: [
      {
        id: "reading",
        name: "Reading a scan",
        practice: "Before trusting the highest point, ask what happens between the points.",
      },
    ],
    team: [
      { ai: false, expertise: "Runs the beamline schedule", id: "lead", role: "Lab lead" },
      { ai: false, expertise: "Set up the detector", id: "postdoc", role: "Postdoc" },
      { ai: true, expertise: "Runs scans when asked", id: "ai", role: "AI assistant" },
    ],
    title: "Where should the detector sit tonight?",
    variant: "work" as const,
  };
}

type CaseChoice = { beat: string; inputs: Record<string, number>; move: string };

const pick = (beat: string, move: string): CaseChoice => ({ beat, inputs: {}, move });

export const CASE_STRONG_PATH = [
  pick("start", "ask-ai"),
  pick("report", "explain-plain"),
  pick("result", "ship"),
];

export const CASE_WEAK_PATH = [pick("start", "launch"), pick("launched", "keep-live")];

export function chapterCaseContentFixture() {
  return { case: chapterCaseFixture(), screen: { kind: "case" as const } };
}
