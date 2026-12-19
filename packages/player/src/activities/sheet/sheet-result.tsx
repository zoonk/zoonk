import { submittedControls } from "@zoonk/core/library/activities/activity-answer-schema";
import {
  type ActivityContentFor,
  getActivityTemplate,
} from "@zoonk/core/library/activities/activity-templates";
import { useExtracted } from "next-intl";
import { LessonQuestion } from "../../lesson/_components/lesson-step-text";
import { type ActivityPractice } from "../_utils/define-activity-renderer";

function SheetTitle({ id }: { id: string }) {
  const t = useExtracted();
  return <LessonQuestion id={id}>{t("You’ve allocated the full amount.")}</LessonQuestion>;
}

function sheetResult({ check }: ActivityContentFor<"sheet">) {
  return check.kind === "explore" ? { title: (id: string) => <SheetTitle id={id} /> } : undefined;
}

export const practice: ActivityPractice<"sheet"> = {
  distance: ({ fields }, answer) => {
    const initial = Object.fromEntries(
      fields.rows.filter((row) => row.edit).map((row) => [row.id, row.initial]),
    );

    const state = getActivityTemplate("sheet")?.read(fields, {
      ...initial,
      ...submittedControls(answer),
    });

    return state?.readings.kind === "sheet" ? Math.abs(state.readings.remainder) : Infinity;
  },
  result: sheetResult,
};
