import { ALLOWANCE_SHOWS_FROM, type Allowance } from "../../../entitlements/contract";
import { type ExamMomentView } from "../../../exams/view/exam-view-contract";
import { type GoalStop } from "../../../stops/goal-next-contract";
import { type LearnCover, type LearnQuietRow, type LearnView } from "../learn-contract";

type CoverFacts = Pick<LearnView, "examOver" | "next" | "rebuild"> & {
  exam: Pick<ExamMomentView, "stage"> | null;
};

export function pickCover({ exam, examOver, next, rebuild }: CoverFacts): LearnCover {
  if (exam?.stage === "dayBefore" || exam?.stage === "examDay") {
    return "examDay";
  }

  if (examOver) {
    return "examOver";
  }

  if (next) {
    return "stop";
  }

  return rebuild ? "rebuild" : "finished";
}

/** Few free lessons are left, unless what's next already says they ran out. */
function isRunningOut({
  allowance,
  next,
}: {
  allowance: Pick<Allowance, "items" | "tier"> | null;
  next: GoalStop | null;
}): boolean {
  const remaining = allowance?.items.find(({ kind }) => kind === "lessonStart")?.remaining ?? null;

  return (
    allowance?.tier === "free" &&
    remaining !== null &&
    remaining <= ALLOWANCE_SHOWS_FROM &&
    !next?.hold
  );
}

type QuietFacts = Pick<
  LearnView,
  "examChoice" | "focusTest" | "next" | "rebuild" | "sourceChange"
> & {
  allowance: Pick<Allowance, "items" | "tier"> | null;
  cover: LearnCover;
  mistakes: GoalStop | null;
  pronunciationDue: boolean;
  returning: GoalStop | null;
  uploadRequest: unknown;
};

/** What the plan needs decided comes first, then practice of the learner's own, then the free lessons. */
export function pickQuietRow({
  allowance,
  cover,
  examChoice,
  focusTest,
  mistakes,
  next,
  pronunciationDue,
  rebuild,
  returning,
  sourceChange,
  uploadRequest,
}: QuietFacts): LearnQuietRow | null {
  const rows: [LearnQuietRow["kind"], boolean, GoalStop | null][] = [
    ["rebuild", rebuild !== null && cover !== "rebuild", null],
    ["sourceChange", sourceChange !== null, null],
    ["uploadRequest", uploadRequest !== null, null],
    ["examChoice", examChoice !== null, null],
    ["focusTest", focusTest !== null, null],
    ["mistakes", mistakes !== null, mistakes],
    ["returning", returning !== null, returning],
    ["pronunciation", pronunciationDue, null],
    ["allowance", isRunningOut({ allowance, next }), null],
  ];

  const [kind, , stop] = rows.find(([, offered]) => offered) ?? [];

  return kind ? { kind, stop: stop ?? null } : null;
}
