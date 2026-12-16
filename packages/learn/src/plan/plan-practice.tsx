"use client";

import { ListGroup } from "../_components/list-group";
import { RequestScope } from "./layout-shared";
import { usePlanScreen } from "./plan-context";
import { PracticeAmountRow, ReviewRow } from "./study-rows";

/** An exam's list has these rows among its own settings. */
export function PlanPractice() {
  const { goal } = usePlanScreen();

  if (goal.kind === "exam") {
    return null;
  }

  return (
    <ListGroup>
      <RequestScope name="practiceAmount">
        <PracticeAmountRow />
      </RequestScope>
      <RequestScope name="review">
        <ReviewRow />
      </RequestScope>
    </ListGroup>
  );
}
