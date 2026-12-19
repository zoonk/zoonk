import { submittedControls } from "@zoonk/core/library/activities/activity-answer-schema";
import { type ActivityContentFor } from "@zoonk/core/library/activities/activity-templates";
import { useExtracted } from "next-intl";
import { LessonQuestion } from "../../lesson/_components/lesson-step-text";
import { type ActivityPractice } from "../_utils/define-activity-renderer";

function BoardTitle({ days, id }: { days: number; id: string }) {
  const t = useExtracted();

  return (
    <LessonQuestion id={id}>
      {t("Finished in {days, plural, one {# day} other {# days}}", { days })}
    </LessonQuestion>
  );
}

function boardResult({ fields }: ActivityContentFor<"board">) {
  if ("mode" in fields) {
    return;
  }

  return { title: (id: string) => <BoardTitle id={id} days={fields.days} /> };
}

export const practice: ActivityPractice<"board"> = {
  distance: ({ fields }, answer) => {
    if ("mode" in fields) {
      return (
        fields.cards.length - (answer?.kind === "assignment" ? Object.keys(answer.pairs).length : 0)
      );
    }

    const { day, previous } = submittedControls(answer) ?? {};
    return fields.days * (previous === undefined ? 2 : 1) - (day ?? 0);
  },
  result: boardResult,
};
