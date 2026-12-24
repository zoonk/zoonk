import "server-only";
import { readGoalPurpose } from "@zoonk/utils/goal-purpose";
import { isJsonObject } from "@zoonk/utils/json";
import { assignSittings } from "../../../exams/_utils/exam-sittings";
import { defaultDisplayName } from "../../../goals/_utils/goal-display-name";
import { type GoalUnderstandingView } from "../onboarding-contract";
import { goalUnderstandingViewSchema } from "../onboarding-view-schemas";

function isDated(date: unknown): date is { date: string } {
  return isJsonObject(date) && typeof date.date === "string";
}

/** A card stored before dates carried their sitting groups them as it did then: close dates together. */
function readStoredDates(dates: unknown): unknown {
  return Array.isArray(dates) &&
    dates.every((date) => isDated(date)) &&
    dates.some((date) => !("sitting" in date))
    ? assignSittings({ days: dates, sittingDays: 1 })
    : dates;
}

function readStoredGoal(goal: unknown): unknown {
  if (!isJsonObject(goal) || !isJsonObject(goal.draft)) {
    return goal;
  }

  const { dailyMinutes: _dailyMinutes, targetDate, ...fields } = goal.draft;

  if (isJsonObject(fields.details)) {
    const { followUps: _questions, purpose, ...details } = fields.details;
    const kept = readGoalPurpose(purpose);
    fields.details = kept ? { ...details, purpose: kept } : details;
  }

  return {
    ...goal,
    draft: { ...fields, ...(fields.kind === "exam" && { targetDate }) },
    examDates: readStoredDates(goal.examDates),
  };
}

function readStoredShape(value: unknown): unknown {
  if (isJsonObject(value) && value.status === "goals" && Array.isArray(value.goals)) {
    return { ...value, goals: value.goals.map(readStoredGoal) };
  }

  return isJsonObject(value) && value.status === "unclear" && !value.question
    ? { choices: [], question: "", status: "unclear" }
    : value;
}

/** A stored understanding is read back through its contract, so an old shape can't leak out. */
export function parseStoredUnderstanding(value: unknown): GoalUnderstandingView | null {
  const parsed = goalUnderstandingViewSchema.safeParse(readStoredShape(value)).data;

  if (!parsed || parsed.status !== "goals") {
    return parsed ?? null;
  }

  return {
    ...parsed,
    goals: parsed.goals.map((goal) => ({
      ...goal,
      draft: {
        ...goal.draft,
        displayName: goal.draft.displayName ?? defaultDisplayName(goal.draft),
      },
    })),
  };
}

/** On read, not when the card is saved: a card's date can become today overnight, and its aim's choices follow the level. */
