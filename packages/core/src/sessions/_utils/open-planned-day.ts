import "server-only";
import { refreshGoalTestSummary } from "../../learner/placement/_utils/test-sitting";
import { persistEntitlementLapseRefill } from "./entitlement-lapse-refill";
import { hasSameGoalInputs } from "./goal-input-snapshot";
import { persistStudyDay } from "./persist-study-day";
import { type PlannedStudyDay, planStudyDay } from "./plan-study-day";
import { findSavedDaySession } from "./saved-day-session";
import { openSavedDay } from "./saved-mock-review";
import { type SelectedDayPlan, selectDayPlan } from "./selected-day-plan";
import { type SessionDayContext } from "./session-placement";
import { type StudySessionRow } from "./study-session-access";

export type OpenPlannedDay =
  | { created: boolean; initialDay?: PlannedStudyDay; session: StudySessionRow; status: "opened" }
  | { status: "empty" | "stale" | "preparing" };

/** Select one resolution per request; a conflict must start a new HTTP request rather than silently reselecting. */
export async function openPlannedDay(
  context: SessionDayContext & { keepEmpty?: boolean },
): Promise<OpenPlannedDay> {
  const { goal, now, timeZone, userId } = context;
  const saved = await findSavedDaySession({ goalId: goal.id, now, timeZone, userId });

  if (saved) {
    const refilled = await persistEntitlementLapseRefill({ goal, session: saved, timeZone });

    if (!refilled) {
      return { status: "stale" };
    }

    const session = await openSavedDay({ session: refilled, timeZone });
    // Every Start catches up a Focus test summary a write left behind; a new day's plan save does it.
    await refreshGoalTestSummary(goal);
    return { created: false, session, status: "opened" };
  }

  return savePlannedDay(context);
}

export async function savePlannedDay(
  context: SessionDayContext & {
    keepEmpty?: boolean;
    matches?: (planned: PlannedStudyDay) => boolean;
  },
): Promise<OpenPlannedDay> {
  const { goal, now, timeZone, userId } = context;
  const planDay = (selection: SelectedDayPlan) => planStudyDay({ ...context, selection });
  const selection = await selectDayPlan({ goal, now, planDay, timeZone });

  if (!selection) {
    return { status: "preparing" };
  }

  if (!hasSameGoalInputs({ current: selection.context.goal, planned: goal })) {
    return { status: "stale" };
  }

  const planned = selection.opened ?? (await planDay(selection));

  if (context.matches && !context.matches(planned)) {
    return { status: "stale" };
  }

  if (
    planned.blocks.length === 0 &&
    planned.missions.picks.length === 0 &&
    !context.keepEmpty &&
    !selection.computed &&
    !selection.inputKeyUpdate
  ) {
    return { status: "empty" };
  }

  const written = await persistStudyDay({ context, planned, selection });

  if (written.status === "stale") {
    return { status: "stale" };
  }

  const session = await findSavedDaySession({ goalId: goal.id, now, timeZone, userId });

  if (!session) {
    return { status: "stale" };
  }

  return {
    created: written.status === "created",
    initialDay: written.status === "created" ? planned : undefined,
    session,
    status: "opened",
  };
}
