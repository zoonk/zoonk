"use client";

import { askForMissingAction } from "@/lib/marks-actions";
import { getReportsPath } from "@/lib/school-paths";
import { useChange } from "@/lib/use-change";
import { type SeenGrades } from "@zoonk/core/schools/marks/see-grades";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { TASK_MAIN_ACTION_CLASS } from "@zoonk/learn/_components/task-layout";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { LearnLink } from "@zoonk/learn/learn-link";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button, buttonVariants } from "@zoonk/ui/components/button";
import { showSuccessToast } from "@zoonk/ui/components/toast";
import { useExtracted } from "next-intl";
import {
  type GradeColumn,
  type GradeStudent,
  findToAsk,
  hasOnlyComments,
  isTermTyped,
} from "./sheet-view";

const FEW = 2;

type Term = SeenGrades["terms"][number];

/** Two are named, and more are counted. */
function useAskLabel() {
  const t = useExtracted();
  const locale = useAppLocale();
  const list = new Intl.ListFormat(locale, { type: "conjunction" });

  return ({ students, title }: { students: readonly GradeStudent[]; title: string }) =>
    students.length <= FEW
      ? t({
          description:
            "[button] Puts work a student still owes on their page. {names} is one or two first names and {title} the work.",
          message: "Ask {names} for “{title}”",
          values: { names: list.format(students.map(({ name }) => name.short)), title },
        })
      : t({
          description:
            "[button] Puts work some students still owe on their pages. {title} is the work.",
          message:
            "{count, plural, one {Ask # student for “{title}”} other {Ask # students for “{title}”}}",
          values: { count: students.length, title },
        });
}

export function GradesBar({
  columns,
  grades,
  students,
  term,
}: {
  columns: readonly GradeColumn[];
  grades: SeenGrades;
  students: readonly GradeStudent[];
  term: Term;
}) {
  const t = useExtracted();
  const { classId, classSubjectId, may } = grades;
  const askLabel = useAskLabel();
  const { change, pending } = useChange();

  const toAsk =
    may.changeMarks && may.giveWork && !term.closedOn ? findToAsk({ columns, students }) : null;

  const href = getReportsPath({ classId, subjectId: classSubjectId, termKey: term.key });

  const isReportTime =
    hasOnlyComments(grades) || (term.isEnding && isTermTyped({ columns, students, term }));

  const reports =
    isReportTime && !toAsk ? (
      <EnterLink href={href}>{t("Report cards")}</EnterLink>
    ) : (
      <LearnLink className={buttonVariants({ size: "xl", variant: "outline" })} href={href}>
        {t("Report cards")}
      </LearnLink>
    );

  // What's missing comes before the report cards. It goes to students, so no key presses it.
  return (
    <BottomBar>
      {toAsk ? (
        <BottomBarActions secondary={reports} stackSecondary>
          <Button
            busy={pending}
            className={TASK_MAIN_ACTION_CLASS}
            onClick={() =>
              change(
                () =>
                  askForMissingAction({
                    classSubjectId,
                    columnId: toAsk.column.id,
                    enrollmentIds: toAsk.students.map(({ enrollmentId }) => enrollmentId),
                  }),
                { onDone: () => showSuccessToast(t("It’s on their Today to hand in")) },
              )
            }
            size="xl"
          >
            {askLabel({ students: toAsk.students, title: toAsk.column.title })}
          </Button>
        </BottomBarActions>
      ) : (
        <BottomBarActions>{reports}</BottomBarActions>
      )}
    </BottomBar>
  );
}
