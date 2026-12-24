import { useExtracted } from "next-intl";
import { LessonQuestion } from "../../lesson/_components/lesson-step-text";
import { type ActivityPractice } from "../_utils/define-activity-renderer";

function SheetTitle({ id }: { id: string }) {
  const t = useExtracted();
  return <LessonQuestion id={id}>{t("You’ve allocated the full amount.")}</LessonQuestion>;
}

export const practice: ActivityPractice<"sheet"> = {
  result: () => ({ title: (id) => <SheetTitle id={id} /> }),
};
