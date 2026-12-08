import { createFixedScore } from "@/lib/score";
import { type TaskScorer } from "@/lib/types";
import { isJsonObject } from "@zoonk/utils/json";
import { type LanguageFocus } from "@zoonk/utils/language-focus";

const FULL = 10;
const MIN_SCORE = 1;
const MISS_PENALTY = 2;

type ExpectedGoal = {
  /**
   * Whether the reading leaves the app to ask whose it is: it varies by country and no country
   * came with it. False when either reading that places it is right (one country's own exam, or
   * one the words placed).
   */
  asksCountry?: boolean;
  /** How much a learn goal asks for: a whole subject, or one bounded thing inside one. */
  breadth?: "bounded" | "field";
  /** Null when the words name no country the content is for. */
  contentCountry?: string | null;
  /** A country the content must not be for, such as the learner's nationality. */
  contentCountryNot?: string;
  countryDependent?: boolean;
  displayName?: RegExp;
  /** Countries the reading must offer first when it asks whose exam it is. */
  examCountries?: string[];
  examDay?: "booked" | "official" | null;
  examMonth?: number;
  /** True when the learner says they haven't booked the test's day yet. */
  examNotBooked?: boolean;
  /** Null when the words state no version of the exam as settled: none, a doubted or rejected one, or several. */
  examOption?: RegExp | null;
  /** Null when the goal must name no public exam: a test on the learner's own material. */
  examName?: RegExp | null;
  examSubjects?: RegExp[] | null;
  examTarget?: "admission" | "position" | "score" | null;
  examYear?: number;
  hasTargetDate?: boolean;
  languageFocus?: LanguageFocus;
  month?: string;
  nativeLanguage?: string;
  ownLevel?: string;
  purpose?: string;
  /** Null when the words give no reason, such as a line the app wrote from the learner's choice. */
  reason?: null;
  subjectIsDiscipline?: boolean;
  /** The exact day, for a relative date the words give. */
  targetDate?: string;
  targetLanguage?: string;
  /** Null when the words name no country of the language. */
  targetRegion?: string | null;
  kind: "exam" | "language" | "learn";
  hasTarget?: boolean;
  targetScore?: RegExp;
  targetCourse?: RegExp;
  targetPosition?: RegExp;
  /** The position must not name it: an area the learner rejects, doubts or names for another goal. */
  targetPositionLeavesOut?: RegExp;
  institution?: RegExp;
  role?: RegExp;
  title?: RegExp;
};

export type UnderstandGoalExpected = {
  dailyMinutes?: number;
  /** A follow-up question it must ask, or null when the words leave nothing to ask. */
  followUp?: RegExp | null;
  goals?: ExpectedGoal[];
  hasStudyTime?: boolean;
  route: "explain" | "goals" | "instrument" | "unclear" | "unsafe";
  studyDays?: number[];
};

type Output = Record<string, unknown>;

function show(value: unknown): string {
  return JSON.stringify(value) ?? "undefined";
}

function readOutput(output: string): Output | null {
  try {
    const parsed: unknown = JSON.parse(output);
    return isJsonObject(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function matchesText({ pattern, value }: { pattern: RegExp | undefined; value: unknown }) {
  return !pattern || (typeof value === "string" && pattern.test(value));
}

function checkExamSubjects({ expected, value }: { expected: ExpectedGoal; value: unknown }) {
  const subjects = Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];

  if (expected.examSubjects === undefined) {
    return true;
  }

  if (expected.examSubjects === null) {
    return subjects.length === 0;
  }

  const unmatched = [...subjects];

  return (
    subjects.length === expected.examSubjects.length &&
    expected.examSubjects.every((pattern) => {
      const index = unmatched.findIndex((subject) => pattern.test(subject));
      return index !== -1 && unmatched.splice(index, 1).length === 1;
    })
  );
}

function getExamChecks({
  expected,
  goal,
}: {
  expected: ExpectedGoal;
  goal: Record<string, unknown>;
}): [boolean, string][] {
  return [
    [
      expected.examName === null
        ? !goal.examName
        : matchesText({ pattern: expected.examName, value: goal.examName }),
      `exam ${show(goal.examName)}`,
    ],
    [
      checkExamSubjects({ expected, value: goal.examSubjects }),
      `exam subjects ${show(goal.examSubjects)}`,
    ],
    [
      expected.examYear === undefined || goal.examYear === expected.examYear,
      `exam year ${show(goal.examYear)}`,
    ],
    [
      expected.examMonth === undefined || goal.examMonth === expected.examMonth,
      `exam month ${show(goal.examMonth)}`,
    ],
    [
      expected.examTarget === undefined || (goal.examTarget ?? null) === expected.examTarget,
      `exam target ${show(goal.examTarget)}`,
    ],
    [
      expected.examDay === undefined || (goal.examDay ?? null) === expected.examDay,
      `exam day ${show(goal.examDay)}`,
    ],
    [
      expected.examOption === null
        ? !goal.examOption
        : matchesText({ pattern: expected.examOption, value: goal.examOption }),
      `exam option ${show(goal.examOption)}`,
    ],
    [
      expected.examNotBooked === undefined ||
        Boolean(goal.examNotBooked) === expected.examNotBooked,
      `not booked ${show(goal.examNotBooked)}`,
    ],
  ];
}

function getCountryChecks({
  expected,
  goal,
}: {
  expected: ExpectedGoal;
  goal: Record<string, unknown>;
}): [boolean, string][] {
  const asksCountry = goal.countryDependent === true && !goal.contentCountry;

  return [
    [
      expected.asksCountry === undefined || asksCountry === expected.asksCountry,
      asksCountry ? "asks whose it is" : "never asks whose it is",
    ],
    [
      (expected.examCountries ?? []).every(
        (code) => Array.isArray(goal.examCountries) && goal.examCountries.includes(code),
      ),
      `exam countries ${show(goal.examCountries)}`,
    ],
    [
      expected.contentCountry === undefined ||
        (goal.contentCountry ?? null) === expected.contentCountry,
      `content country ${show(goal.contentCountry)}`,
    ],
    [
      expected.contentCountryNot === undefined ||
        goal.contentCountry !== expected.contentCountryNot,
      `content country ${show(goal.contentCountry)}`,
    ],
    [
      expected.countryDependent === undefined ||
        goal.countryDependent === expected.countryDependent,
      `country dependent ${show(goal.countryDependent)}`,
    ],
  ];
}

function checkGoal({ expected, goal }: { expected: ExpectedGoal; goal: unknown }): string[] {
  if (!isJsonObject(goal)) {
    return [`missing ${expected.kind} goal`];
  }

  const targetDate = typeof goal.targetDate === "string" ? goal.targetDate : null;
  const hasTarget = [goal.targetScore, goal.targetCourse, goal.targetPosition].some(Boolean);

  const checks: [boolean, string][] = [
    [goal.kind === expected.kind, `kind ${show(goal.kind)} instead of ${expected.kind}`],
    ...getExamChecks({ expected, goal }),
    [
      expected.hasTargetDate === undefined || Boolean(targetDate) === expected.hasTargetDate,
      `date ${show(targetDate)}`,
    ],
    [
      !expected.month || Boolean(targetDate?.startsWith(expected.month)),
      `date ${show(targetDate)} not in ${expected.month}`,
    ],
    [
      expected.targetDate === undefined || targetDate === expected.targetDate,
      `date ${show(targetDate)} instead of ${expected.targetDate}`,
    ],
    [expected.reason === undefined || !goal.reason, `reason ${show(goal.reason)}`],
    [
      !expected.targetLanguage || goal.targetLanguage === expected.targetLanguage,
      `language ${show(goal.targetLanguage)}`,
    ],
    [
      expected.targetRegion === undefined || (goal.targetRegion ?? null) === expected.targetRegion,
      `country ${show(goal.targetRegion)}`,
    ],
    ...getCountryChecks({ expected, goal }),
    [
      !expected.nativeLanguage || goal.nativeLanguage === expected.nativeLanguage,
      `speaks ${show(goal.nativeLanguage)}`,
    ],
    [!expected.ownLevel || goal.ownLevel === expected.ownLevel, `level ${show(goal.ownLevel)}`],
    [
      matchesText({ pattern: expected.targetScore, value: goal.targetScore }),
      `target score ${show(goal.targetScore)}`,
    ],
    [
      matchesText({ pattern: expected.targetCourse, value: goal.targetCourse }),
      `course ${show(goal.targetCourse)}`,
    ],
    [
      matchesText({ pattern: expected.targetPosition, value: goal.targetPosition }),
      `position ${show(goal.targetPosition)}`,
    ],
    [
      !expected.targetPositionLeavesOut ||
        typeof goal.targetPosition !== "string" ||
        !expected.targetPositionLeavesOut.test(goal.targetPosition),
      `position ${show(goal.targetPosition)} names what it should leave out`,
    ],
    [
      matchesText({ pattern: expected.institution, value: goal.institution }),
      `institution ${show(goal.institution)}`,
    ],
    [!expected.purpose || goal.purpose === expected.purpose, `purpose ${show(goal.purpose)}`],
    [!expected.breadth || goal.breadth === expected.breadth, `breadth ${show(goal.breadth)}`],
    [
      expected.subjectIsDiscipline === undefined ||
        goal.subjectIsDiscipline === expected.subjectIsDiscipline,
      `subject is discipline ${show(goal.subjectIsDiscipline)}`,
    ],
    [
      !expected.languageFocus || goal.languageFocus === expected.languageFocus,
      `languageFocus ${show(goal.languageFocus)}`,
    ],
    [matchesText({ pattern: expected.role, value: goal.role }), `role ${show(goal.role)}`],
    [!expected.hasTarget || hasTarget, "target missing"],
    [
      matchesText({ pattern: expected.displayName, value: goal.displayName }),
      `displayName ${show(goal.displayName)}`,
    ],
    [matchesText({ pattern: expected.title, value: goal.title }), `title ${show(goal.title)}`],
  ];

  return [...checks.filter(([ok]) => !ok).map(([, problem]) => problem), ...checkTitle(goal)];
}

const ROW_FIELDS = ["examYear", "targetCourse", "targetScore"] as const;
const EXAM_ROW_FIELDS = [...ROW_FIELDS, "targetPosition"] as const;

const MAX_TITLE_WORDS = 8;

function checkTitle(goal: Record<string, unknown>): string[] {
  const title = typeof goal.title === "string" ? goal.title.toLowerCase() : "";
  const words = title.split(/\s+/u).filter(Boolean).length;

  const fields = goal.kind === "exam" ? EXAM_ROW_FIELDS : ROW_FIELDS;

  const repeated = fields.filter((field) => {
    const value = goal[field];
    const text = typeof value === "string" || typeof value === "number" ? String(value) : "";

    return text !== "" && title.includes(text.toLowerCase());
  });

  return [
    ...(words > MAX_TITLE_WORDS ? [`title has ${words} words`] : []),
    ...repeated.map((field) => `title repeats ${field}`),
  ];
}

function checkFollowUp({ expected, output }: { expected: UnderstandGoalExpected; output: Output }) {
  const questions = Array.isArray(output.followUps)
    ? output.followUps.filter((item): item is string => typeof item === "string")
    : [];

  if (expected.followUp === undefined) {
    return true;
  }

  if (expected.followUp === null) {
    return questions.length === 0;
  }

  const pattern = expected.followUp;
  return questions.some((question) => pattern.test(question));
}

function checkSchedule({ expected, output }: { expected: UnderstandGoalExpected; output: Output }) {
  const days = Array.isArray(output.studyDays) ? output.studyDays : [];

  const checks: [boolean, string][] = [
    [
      expected.dailyMinutes === undefined || output.dailyMinutes === expected.dailyMinutes,
      `minutes ${show(output.dailyMinutes)}`,
    ],
    [!expected.hasStudyTime || typeof output.studyTime === "string", "study time missing"],
    [
      !expected.studyDays ||
        (days.length === expected.studyDays.length &&
          expected.studyDays.every((day) => days.includes(day))),
      `days ${JSON.stringify(days)}`,
    ],
    [checkFollowUp({ expected, output }), `follow-ups ${show(output.followUps)}`],
  ];

  return checks.filter(([ok]) => !ok).map(([, problem]) => problem);
}

export const scoreUnderstandGoal: TaskScorer<UnderstandGoalExpected> = ({ output, testCase }) => {
  const expected = testCase.expected;
  const parsed = readOutput(output);

  if (!expected || !parsed) {
    return createFixedScore({ conclusion: "Unreadable output", score: MIN_SCORE });
  }

  const classification = {
    expected: expected.route,
    predicted: typeof parsed.route === "string" ? parsed.route : null,
  };

  if (parsed.route !== expected.route) {
    return {
      ...createFixedScore({ conclusion: `Route ${show(parsed.route)}`, score: MIN_SCORE }),
      classification,
    };
  }

  const goals = Array.isArray(parsed.goals) ? parsed.goals : null;

  const problems = [
    ...(expected.goals && goals && goals.length !== expected.goals.length
      ? [`${goals.length} goals`]
      : []),
    ...(goals
      ? (expected.goals ?? []).flatMap((goal, index) =>
          checkGoal({ expected: goal, goal: goals[index] }),
        )
      : []),
    ...(goals ? checkSchedule({ expected, output: parsed }) : []),
  ];

  const score = Math.max(MIN_SCORE, FULL - problems.length * MISS_PENALTY);

  return {
    ...createFixedScore({ conclusion: problems.join("; ") || "None", score }),
    classification,
  };
};
