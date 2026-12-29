"use client";

import {
  askForMissingAction,
  closeTermAction,
  shareTermAction,
  takeBackTermAction,
} from "@/lib/marks-actions";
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
import { useExtracted } from "next-intl";
import { useState } from "react";
import { OpenTestsSheet } from "./open-tests-sheet";
import { type GradeColumn, type GradeStudent, findToAsk } from "./sheet-view";
import { useShownNote } from "./use-shown-note";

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
  const sayShown = useShownNote(grades.timeZone);
  const { classId, classSubjectId } = grades;

  const { change, pending } = useChange({
    alreadySeen: t("Students can already see it."),
    notClosed: t("Close it first."),
  });

  const shared = { classSubjectId, termKey: term.key };

  const reportsPath = getReportsPath({ classId, subjectId: classSubjectId, termKey: term.key });

  const reportsLabel = t({
    description: "Opens the comments a teacher writes.",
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

  if (term.shown?.isOut) {
    return reports && <BottomBar>{reports}</BottomBar>;
  }

  if (term.shown) {
    return (
      <BottomBar note={sayShown(term.shown)}>
        <BottomBarActions>
          {reports}
          <Button
            busy={pending}
            onClick={() => change(() => takeBackTermAction(shared))}
            size="xl"
            variant="outline"
          >
            {t({
              description: "Stops results from coming out at the hour they were going to.",
              message: "Don’t share yet",
            })}
          </Button>
        </BottomBarActions>
      </BottomBar>
    );
  }

  const share = () => change(() => shareTermAction(shared));

  const shareLabel = t({
    description: "Sends a class's results to students, then families.",
    message: "Share results",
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
 * The one thing left to do with a term: write its first grade, ask for what's missing, go to it, close the term in
 * its last week,
 * then share it. Nothing is asked of a teacher in between, so there's no bar.
 */
export function GradesBar({
  columns,
  grades,
  onAdd,
  onFindMissing,
  students,
  term,
  words,
}: {
  columns: readonly GradeColumn[];
  grades: SeenGrades;
  /** Starts a sheet that's still blank. */
  onAdd: (() => void) | null;
  onFindMissing: (() => void) | null;
  students: readonly GradeStudent[];
  term: Term;
  words: Words;
}) {
  const t = useExtracted();
  const askLabel = useAskLabel();
  const [showsOpenTests, setShowsOpenTests] = useState(false);
  const { classId, classSubjectId, hasComments, may } = grades;

  const { change, pending } = useChange({
    missing: t("Somebody still has a grade missing."),
    notYet: t("This opens in the last week."),
    testOpen: t("Somebody is still taking a test."),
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
          {askLabel({ students: toAsk.students, title: toAsk.column.title })}
        </EnterButton>
      </BottomBar>
    );
  }

  const reports = hasReports && term.isEnding && (
    <LearnLink
      className={buttonVariants({ size: "xl", variant: "outline" })}
      href={getReportsPath({ classId, subjectId: classSubjectId, termKey: term.key })}
    >
      {t({ description: "Opens the comments a teacher writes.", message: "Comments" })}
    </LearnLink>
  );

  const first = onAdd && !hasOnlyComments && (
    <EnterButton aria-haspopup="dialog" onClick={onAdd}>
      {t({
        description: "[button] Starts a class's sheet of grades, which is still blank.",
        message: "Enter grades",
      })}
    </EnterButton>
  );

  if (!term.isEnding) {
    return first && <BottomBar>{first}</BottomBar>;
  }

  if (
    hasOnlyComments &&
    students.some(({ hasLeft, terms }) => !hasLeft && !terms[term.key]?.hasComment)
  ) {
    return (
      <BottomBar>
        <EnterLink href={getReportsPath({ classId, subjectId: classSubjectId, termKey: term.key })}>
          {t({ description: "Opens the comments a teacher writes.", message: "Comments" })}
        </EnterLink>
      </BottomBar>
    );
  }

  const close = () => {
    if (term.openTests.length > 0) {
      setShowsOpenTests(true);
    } else {
      change(() => closeTermAction({ classSubjectId, termKey: term.key }));
    }
  };

  return (
    <BottomBar>
      <BottomBarActions>
        {reports}
        {first && (
          <Button busy={pending} onClick={close} size="xl" variant="outline">
            {words.closeTerm}
          </Button>
        )}
        {first}
        {onFindMissing && (
          <EnterButton onClick={onFindMissing}>
            {t({
              description: "Goes to the first mark a student still owes.",
              message: "See what’s missing",
            })}
          </EnterButton>
        )}
        {!first && !onFindMissing && (
          <EnterButton busy={pending} onClick={close}>
            {words.closeTerm}
          </EnterButton>
        )}
      </BottomBarActions>
      {showsOpenTests && term.openTests.length > 0 && (
        <OpenTestsSheet onClose={() => setShowsOpenTests(false)} tests={term.openTests} />
      )}
    </BottomBar>
  );
}
