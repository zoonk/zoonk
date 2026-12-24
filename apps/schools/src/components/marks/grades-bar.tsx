"use client";

import {
  askForMissingAction,
  closeTermAction,
  shareTermAction,
  takeBackTermAction,
} from "@/lib/marks-actions";
import { getTimeOfDay } from "@/lib/school-clock";
import { getReportsPath } from "@/lib/school-paths";
import { useChange } from "@/lib/use-change";
import { type SeenGrades } from "@zoonk/core/schools/marks/see-grades";
import { type Words } from "@zoonk/core/schools/places/place-words-schema";
import { EnterButton, EnterLink } from "@zoonk/learn/_components/enter-button";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { LearnLink } from "@zoonk/learn/learn-link";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button, buttonVariants } from "@zoonk/ui/components/button";
import { showSuccessToast } from "@zoonk/ui/components/toast";
import { getIsoDay } from "@zoonk/utils/calendar-day";
import { formatIsoDate, formatTimeOfDay } from "@zoonk/utils/date-format";
import { useExtracted } from "next-intl";
import { type GradeColumn, type GradeStudent, findToAsk } from "./sheet-view";

const FEW = 2;

type Term = SeenGrades["terms"][number];

/** A weekday and an hour by the school's own clock, wherever the teacher is. */
function useClock(timeZone: string) {
  const locale = useAppLocale();

  return (moment: string) => {
    const isoDate = getIsoDay({ now: new Date(moment), timeZone });

    return [
      formatIsoDate({ isoDate, locale, role: "weekday", today: isoDate }),
      formatTimeOfDay({ locale, time: getTimeOfDay(moment, timeZone) }),
    ].join(" ");
  };
}

/** Two are named, and more are counted. */
function useAskLabel() {
  const t = useExtracted();
  const locale = useAppLocale();
  const list = new Intl.ListFormat(locale, { type: "conjunction" });

  return (students: readonly GradeStudent[]) =>
    students.length <= FEW
      ? t({
          description:
            "[button] Puts work a student still owes on their page. {names} is one or two first names.",
          message: "Ask {names} for it",
          values: { names: list.format(students.map(({ name }) => name.short)) },
        })
      : t("{count, plural, one {Ask # student for it} other {Ask # students for it}}", {
          count: students.length,
        });
}

/** After the term is closed: when everyone sees it, or the button that sends it on its way. */
function SharingBar({
  grades,
  hasReports,
  term,
}: {
  grades: SeenGrades;
  hasReports: boolean;
  term: Term;
}) {
  const t = useExtracted();
  const clock = useClock(grades.timeZone);
  const { classId, classSubjectId } = grades;

  const { change, pending } = useChange({
    alreadySeen: t("Students can already see it."),
    notClosed: t("Close it first."),
  });

  const shared = { classSubjectId, termKey: term.key };

  const reportsPath = getReportsPath({ classId, subjectId: classSubjectId, termKey: term.key });

  const reportsLabel = t({
    description: "[button] Opens the comments a teacher writes.",
    message: "Comments",
  });

  // A report here has words, and somebody's are still to be written.
  const owesComments =
    hasReports &&
    grades.students.some(
      ({ hasLeft, terms }) =>
        !hasLeft && terms[term.key]?.where === "here" && !terms[term.key]?.hasComment,
    );

  const reports = hasReports && (
    <LearnLink className={buttonVariants({ size: "xl", variant: "outline" })} href={reportsPath}>
      {reportsLabel}
    </LearnLink>
  );

  if (term.shown) {
    return (
      <BottomBar
        note={t({
          description: "When a class's results come out. Each is a weekday with a time.",
          message: "Students see it {student}, families {family}",
          values: {
            family: clock(term.shown.familySeesAt),
            student: clock(term.shown.studentSeesAt),
          },
        })}
      >
        <BottomBarActions>
          {reports}
          <Button
            busy={pending}
            onClick={() => change(() => takeBackTermAction(shared))}
            size="xl"
            variant="outline"
          >
            {t({
              description: "[button] Stops results from coming out at the hour they were going to.",
              message: "Don’t share yet",
            })}
          </Button>
        </BottomBarActions>
      </BottomBar>
    );
  }

  const share = () => change(() => shareTermAction(shared));

  const shareLabel = t({
    description: "[button] Sends a class's results to students, then families.",
    message: "Share",
  });

  return (
    <BottomBar>
      {owesComments ? (
        <BottomBarActions>
          <Button busy={pending} onClick={share} size="xl" variant="outline">
            {shareLabel}
          </Button>
          <EnterLink href={reportsPath}>{reportsLabel}</EnterLink>
        </BottomBarActions>
      ) : (
        <BottomBarActions>
          {reports}
          <EnterButton busy={pending} onClick={share}>
            {shareLabel}
          </EnterButton>
        </BottomBarActions>
      )}
    </BottomBar>
  );
}

/**
 * The one thing left to do with a term: ask for what's missing, go to it, close the term in its last week,
 * then share it. Nothing is asked of a teacher in between, so there's no bar.
 */
export function GradesBar({
  columns,
  grades,
  onFindMissing,
  students,
  term,
  words,
}: {
  columns: readonly GradeColumn[];
  grades: SeenGrades;
  onFindMissing: (() => void) | null;
  students: readonly GradeStudent[];
  term: Term;
  words: Words;
}) {
  const t = useExtracted();
  const askLabel = useAskLabel();
  const { classId, classSubjectId, hasComments, may } = grades;

  const { change, pending } = useChange({
    missing: t("Somebody still has a mark missing."),
    notYet: t("This opens in the term’s last week."),
  });

  const hasOnlyComments = Object.values(grades.scales).every(({ kind }) => kind === "comment");
  const hasReports = hasComments || hasOnlyComments;

  if (!may.changeMarks) {
    return null;
  }

  if (term.closedOn) {
    return <SharingBar grades={grades} hasReports={hasReports} term={term} />;
  }

  const toAsk = may.giveWork ? findToAsk({ columns, students }) : null;

  if (toAsk) {
    return (
      <BottomBar>
        <EnterButton
          busy={pending}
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
        >
          {askLabel(toAsk.students)}
        </EnterButton>
      </BottomBar>
    );
  }

  const reports = hasReports && term.isEnding && (
    <LearnLink
      className={buttonVariants({ size: "xl", variant: "outline" })}
      href={getReportsPath({ classId, subjectId: classSubjectId, termKey: term.key })}
    >
      {t({ description: "[button] Opens the comments a teacher writes.", message: "Comments" })}
    </LearnLink>
  );

  if (!term.isEnding) {
    return null;
  }

  if (
    hasOnlyComments &&
    students.some(({ hasLeft, terms }) => !hasLeft && !terms[term.key]?.hasComment)
  ) {
    return (
      <BottomBar>
        <EnterLink href={getReportsPath({ classId, subjectId: classSubjectId, termKey: term.key })}>
          {t({ description: "[button] Opens the comments a teacher writes.", message: "Comments" })}
        </EnterLink>
      </BottomBar>
    );
  }

  return (
    <BottomBar>
      <BottomBarActions>
        {reports}
        {onFindMissing ? (
          <EnterButton onClick={onFindMissing}>
            {t({
              description: "[button] Goes to the first mark a student still owes.",
              message: "See what’s missing",
            })}
          </EnterButton>
        ) : (
          <EnterButton
            busy={pending}
            onClick={() => change(() => closeTermAction({ classSubjectId, termKey: term.key }))}
          >
            {words.closeTerm}
          </EnterButton>
        )}
      </BottomBarActions>
    </BottomBar>
  );
}
