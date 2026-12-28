"use client";

import { ListGroup } from "../_components/list-group";
import { RequestScope } from "./layout-shared";
import { usePlanScreen } from "./plan-context";
import { ReviewRow } from "./study-rows";

/** An exam's list has this row among its own settings. */
export function PlanReview() {
  const { goal } = usePlanScreen();

  if (goal.kind === "exam") {
    return null;
  }

  return (
    <ListGroup>
      <RequestScope name="review">
        <ReviewRow />
      </RequestScope>
    </ListGroup>
  );
}
