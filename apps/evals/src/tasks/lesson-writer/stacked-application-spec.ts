import { type LessonSpec } from "@zoonk/ai/tasks/lesson-spec/lesson-spec-rules";

/**
 * A production plan (7 Dec 2026) whose application asks for a subtotal, its limit and what can't go
 * in a region at once. Learners missed stacked last questions about twice as often as the checks
 * before them, and took twice as long on each.
 */
export const STACKED_APPLICATION_SPEC: LessonSpec = {
  canDo: "Find missing values and describe their possible effect on summaries",
  description:
    "Spot missing sales amounts and customer regions, and explain what incomplete records let you conclude.",
  estimatedMinutes: 3,
  screens: [
    {
      activityTemplate: null,
      brief:
        "Carlos's sales report lists three orders but leaves one amount blank: S81, $24.00; S82, blank; S83, $36.00. Can adding the displayed amounts tell him the day's full sales?",
      kind: "hook",
      skills: [],
      visual: null,
      visualKind: "table",
    },
    {
      activityTemplate: null,
      brief:
        "A missing value is an entry whose value is not recorded: the blank amount for order S82 leaves that order's sales amount unknown.",
      kind: "explanation",
      skills: [0],
      visual: null,
      visualKind: "none",
    },
    {
      activityTemplate: null,
      brief:
        "One report skips the blank when adding $24.00, blank, and $36.00; another replaces it with $0.00 first—which report displays a larger total? Options: 'The first,' 'The second,' 'Neither'; correct: 'Neither'; tempting: 'The first,' because entering zero seems to reduce the total.",
      kind: "guess",
      skills: [1],
      visual: null,
      visualKind: "none",
    },
    {
      activityTemplate: null,
      brief:
        "Skipping the blank and replacing it with zero both produce $60.00: adding zero changes nothing. That is the known subtotal, not a confirmed total for all three orders.",
      kind: "explanation",
      skills: [1],
      visual: null,
      visualKind: "none",
    },
    {
      activityTemplate: null,
      brief:
        "Zero is a recorded amount, not a missing value: a promotional order recorded as $0.00 tells you its amount, while a blank leaves it unknown.",
      kind: "explanation",
      skills: [0],
      visual: null,
      visualKind: "none",
    },
    {
      activityTemplate: null,
      brief:
        "Missing values can appear as text rather than empty cells: if a file's guide defines 'NA' as 'not recorded,' an NA in Region means the customer's region is missing.",
      kind: "explanation",
      skills: [0],
      visual: null,
      visualKind: "none",
    },
    {
      activityTemplate: null,
      brief:
        "Show columns Order, Amount, Region with rows R91/$0.00/West, R92/blank/East, R93/$18.00/NA, R94/$12.00/West; the file guide says NA means not recorded. Ask which cells are missing: correct R92 Amount and R93 Region; include the tempting choice that also flags R91 Amount.",
      kind: "check",
      skills: [0],
      visual: null,
      visualKind: "table",
    },
    {
      activityTemplate: null,
      brief:
        "A record can still help one summary when it cannot help another: an order with $44.00 recorded but no region contributes to overall sales, though you cannot assign it to a region.",
      kind: "explanation",
      skills: [1],
      visual: null,
      visualKind: "none",
    },
    {
      activityTemplate: null,
      brief:
        "Which records are missing matters: if every online order lacks a region, counting only recorded regions describes in-store customers rather than all customers.",
      kind: "explanation",
      skills: [1],
      visual: null,
      visualKind: "none",
    },
    {
      activityTemplate: null,
      brief:
        "Show customer counts: East 4, West 3, Region not recorded 3; every customer belongs to East or West. Ask which conclusion is supported: 'East definitely leads,' 'West definitely leads,' or 'The leader is uncertain' (correct); the tempting answer ignores the three missing regions.",
      kind: "check",
      skills: [1],
      visual: null,
      visualKind: "table",
    },
    {
      activityTemplate: null,
      brief:
        "Show Order/Amount/Region: J61/$45.00/East, J62/blank/West, J63/$25.00/blank, J64/$0.00/West; ask for a report note giving the known sales subtotal and limits on reporting sales by region. Expect $70.00 in known sales, one unknown amount preventing a confirmed full total, and $25.00 that cannot be assigned to a region; reject treating the blank as zero or deleting J63.",
      kind: "application",
      skills: [0, 1],
      visual: null,
      visualKind: "table",
    },
  ],
  skills: [
    {
      description:
        "Recognize unrecorded entries using blanks or documented missing-value markers without confusing them with zero.",
      example:
        "An Amount of $0.00 is recorded data; a blank Amount or a Region marked NA under the file's guide is missing.",
      hard: false,
      name: "Identify missing values",
      topic: "Missing values",
      useCase: "Inspect a sales file before using its amounts or customer details in a report.",
    },
    {
      description:
        "Explain how missing entries limit a summary depending on which values and records are missing.",
      example:
        "Four East customers, three West customers, and three customers with unrecorded regions do not establish which region has more customers.",
      hard: false,
      name: "Describe missing values' effects on summaries",
      topic: "Missing data in summaries",
      useCase: "Add an accurate completeness warning to sales totals and regional comparisons.",
    },
  ],
  title: "Missing data",
};
