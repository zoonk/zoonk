import { type ActivityContentFor } from "@zoonk/core/library/activities/activity-templates";
import { useExtracted } from "next-intl";
import { LessonQuestion } from "../../lesson/_components/lesson-step-text";

function BoardTitle({ days, id }: { days: number; id: string }) {
  const t = useExtracted();

  return (
    <LessonQuestion id={id}>
      {t("Finished in {days, plural, one {# day} other {# days}}", { days })}
    </LessonQuestion>
  );
}

export function boardResult({ fields }: ActivityContentFor<"board">) {
  return { title: (id: string) => <BoardTitle id={id} days={fields.days} /> };
}
