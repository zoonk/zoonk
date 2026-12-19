import { type ActivityContentFor } from "@zoonk/core/library/activities/activity-templates";
import { useExtracted } from "next-intl";
import { LessonQuestion } from "../../lesson/_components/lesson-step-text";

function SheetTitle({ id }: { id: string }) {
  const t = useExtracted();
  return <LessonQuestion id={id}>{t("You’ve allocated the full amount.")}</LessonQuestion>;
}

export function sheetResult({ check }: ActivityContentFor<"sheet">) {
  return check.kind === "explore" ? { title: (id: string) => <SheetTitle id={id} /> } : undefined;
}
