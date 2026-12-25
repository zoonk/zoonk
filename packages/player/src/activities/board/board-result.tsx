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

export const practice: ActivityPractice<"board"> = { result: boardResult };
