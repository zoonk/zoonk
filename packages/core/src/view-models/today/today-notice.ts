export const TODAY_NOTICE_KINDS = [
  "exam",
  "examChoice",
  "focusTest",
  "insight",
  "practice",
  "profileQuestion",
  "rebuild",
  "sourceChange",
  "uploadRequest",
] as const;

type TodayNoticeKind = (typeof TODAY_NOTICE_KINDS)[number];

export type GoalTodayNoticeKind = TodayNoticeKind;

type GoalTodayNotices = {
  exam: { stage: string } | null;
  examChoice: unknown;
  focusTest: unknown;
  insight: unknown;
  practice: boolean;
  profileQuestion: unknown;
  rebuild: unknown;
  sourceChange: unknown;
  uploadRequest: unknown;
};

/**
 * One notice at most for a goal read from its path, the most pressing first. The exam's last days
 * aren't one: what comes next carries the exam's line then.
 */
export function pickGoalTodayNotice(today: GoalTodayNotices): GoalTodayNoticeKind | null {
  const candidates: [GoalTodayNoticeKind, boolean][] = [
    ["exam", today.exam !== null],
    ["rebuild", today.rebuild !== null],
    ["sourceChange", today.sourceChange !== null],
    ["uploadRequest", today.uploadRequest !== null],
    ["examChoice", today.examChoice !== null],
    ["insight", today.insight !== null],
    ["practice", today.practice],
    ["focusTest", today.focusTest !== null],
    ["profileQuestion", today.profileQuestion !== null],
  ];

  return candidates.find(([, available]) => available)?.[0] ?? null;
}
