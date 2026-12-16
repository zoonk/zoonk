"use client";

import { ListGroup } from "../_components/list-group";
import { RequestScope } from "./layout-shared";
import { usePlanScreen } from "./plan-context";
import { ExamChoiceRows, ExamChoiceSections } from "./plan-exam-choices";
import { ExamDateRow } from "./plan-exam-date";
import { FocusRow } from "./plan-focus";
import { KeepStudyingRow } from "./plan-full-course";
import { MockCadenceRow, PracticeAmountRow, ReviewRow } from "./study-rows";
import { PlanWrittenPractice } from "./written-cadence";

/** An exam's own settings as one list, then the choices that need their options in sight. */
export function PlanExam() {
  const { goal } = usePlanScreen();

  if (goal.kind !== "exam") {
    return null;
  }

  return (
    <>
      <ListGroup>
        <RequestScope name="examDate">
          <ExamDateRow />
        </RequestScope>
        <RequestScope name="focus">
          <FocusRow />
        </RequestScope>
        <RequestScope name="choices">
          <ExamChoiceRows />
        </RequestScope>
        <RequestScope name="practiceAmount">
          <PracticeAmountRow />
        </RequestScope>
        <RequestScope name="review">
          <ReviewRow />
        </RequestScope>
        <RequestScope name="mockCadence">
          <MockCadenceRow />
        </RequestScope>
        <RequestScope name="written">
          <PlanWrittenPractice />
        </RequestScope>
        <RequestScope name="keepStudying">
          <KeepStudyingRow />
        </RequestScope>
      </ListGroup>
      <RequestScope name="choices">
        <ExamChoiceSections />
      </RequestScope>
    </>
  );
}
