"use client";

import { type SyllabusView } from "@zoonk/core/view-models/syllabus/syllabus-contract";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { CoverageBar, CoverageLegend } from "../_components/coverage-bar";
import {
  ListRowDescription,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "../_components/list-group";
import { PageSection, PageSectionHeader, PageSectionTitle } from "../_components/page";
import { QuietDisclosure } from "../_components/quiet-disclosure";
import { useFormatProgressShare } from "../_utils/percent";
import { useExamQuestionCount } from "../exam/use-exam-question-count";
import { namesModules } from "./names-modules";
import { SharedExamsNote, useAlsoIn } from "./shared-exams";
import { SubjectGroups } from "./subject-groups";
import { CourseWeightsNote, QuestionsSourceNote } from "./syllabus-notes";
import { type SyllabusSectionSubject, type SyllabusSectionView } from "./syllabus-section-view";
import { type SubjectBar, getSubjectShare, useSubjectProgress } from "./use-subject-progress";

const SECTION_TITLE_ID = "syllabus-title";
const PERCENT = 100;

/** From this width a row shows its exam's question count in a column of its own. */
const QUESTIONS_COLUMNS_CLASS = "@2xl/subjects:grid-cols-[minmax(0,1fr)_6.5rem_minmax(8rem,14rem)]";
const QUESTIONS_STYLE: React.CSSProperties = { width: "6.5rem" };

/** One line a subject: its name, then its bar, so the bars sort the subjects by eye. */
const ROW_GRID_CLASS = cn(
  "grid min-h-11 min-w-0 flex-1 grid-cols-[minmax(0,1fr)_minmax(5rem,40%)] items-center gap-x-3.5 py-2",
  "@max-2xs/subjects:grid-cols-[1fr_auto] @max-2xs/subjects:gap-y-1",
  "@lg/subjects:grid-cols-[minmax(0,1fr)_minmax(7rem,14rem)]",
);

const NOTE_GRID_CLASS = cn(
  "grid min-h-11 min-w-0 flex-1 grid-cols-[minmax(0,1fr)_fit-content(50%)] items-center gap-x-3.5 py-2",
  "@max-2xs/subjects:grid-cols-1 @max-2xs/subjects:gap-y-1 @max-2xs/subjects:*:text-start",
);

/**
 * The bars need their whole length to compare, so where a name leaves less than that, as on a phone,
 * they take a line of their own. As classes these sizes would be in the stylesheet every page waits
 * for.
 */
const WORTH_NAME_STYLE: React.CSSProperties = { flex: "999 1 12rem" };
const WORTH_BAR_STYLE: React.CSSProperties = { flex: "1 1 20rem", maxWidth: "20rem" };

/** The room a bar leaves for its number. */
const WORTH_NUMBER_ROOM = "3rem";
const WORTH_LEAST_WIDTH = "0.375rem";

/**
 * A bar as long as what the subject counts for beside `most`, the one that counts most, filled as
 * far as the learner is ready in it: the gray left is what's still to win.
 */
function SubjectWorthBar({
  bar,
  isMuted,
  most,
  worth,
}: {
  bar: SubjectBar | null;
  isMuted: boolean;
  most: number;
  worth: number;
}) {
  const t = useExtracted();
  const formatShare = useFormatProgressShare();

  return (
    <span className="flex min-w-0 items-center gap-2" style={WORTH_BAR_STYLE}>
      <span
        className="shrink-0"
        style={{
          minWidth: WORTH_LEAST_WIDTH,
          width: `calc((100% - ${WORTH_NUMBER_ROOM}) * ${worth / most})`,
        }}
      >
        <CoverageBar className="h-2" known={bar?.known} studied={bar?.studied ?? 0} />
      </span>
      {/* The bar's own label, at its end, so it's no value in the row's column. */}
      <span className={cn("font-mono text-xs tabular-nums", isMuted && "text-muted-foreground")}>
        {formatShare(worth)}
      </span>
      {bar && (
        <span className="sr-only">
          {t({
            description:
              "Read aloud on an exam's subject, after how much of the exam it's worth: how ready the learner is in it, as a percent.",
            message: "Your preparation: {share}",
            values: { share: formatShare(bar.studied) },
          })}
        </span>
      )}
    </span>
  );
}

function SubjectName({
  note,
  sharedExams,
  subject,
}: {
  /** Why it isn't in the plan, where the row's end has another use. */
  note?: string;
  sharedExams: SyllabusView["sharedExams"];
  subject: SyllabusSectionSubject;
}) {
  const alsoIn = useAlsoIn({ sharedExams, sharedWith: subject.sharedWith });

  return (
    <span className="flex min-w-0 flex-col gap-0.5 @max-2xs/subjects:col-span-full">
      <ListRowTitle
        className={cn("wrap-anywhere", subject.notPlannedReason && "text-muted-foreground")}
      >
        {subject.shortName ?? subject.name}
      </ListRowTitle>

      {alsoIn && <ListRowDescription>{alsoIn}</ListRowDescription>}
      {note && <ListRowDescription>{note}</ListRowDescription>}
    </span>
  );
}

function SubjectQuestions({ questions }: Pick<SyllabusSectionSubject, "questions">) {
  const questionCount = useExamQuestionCount();

  return (
    <span
      className="text-muted-foreground hidden text-right text-xs tabular-nums @2xl/subjects:block"
      style={QUESTIONS_STYLE}
    >
      {questions !== null && questions > 0 && questionCount(questions)}
    </span>
  );
}

type SubjectRowProps = {
  href: string;
  isModule: boolean;
  sharedExams: SyllabusView["sharedExams"];
  showQuestions: boolean;
  subject: SyllabusSectionSubject;
};

function SubjectWorthRow({
  href,
  isModule,
  most,
  sharedExams,
  showQuestions,
  subject,
  worth,
}: SubjectRowProps & { most: number; worth: number }) {
  const { bar, label } = useSubjectProgress({ isModule })(subject);

  return (
    <ListRowLink href={href}>
      <span className="flex min-h-11 min-w-0 flex-1 flex-wrap items-center gap-x-6 gap-y-1.5 py-2.5">
        <span className="min-w-0" style={WORTH_NAME_STYLE}>
          <SubjectName note={bar ? undefined : label} sharedExams={sharedExams} subject={subject} />
        </span>
        {showQuestions && <SubjectQuestions questions={subject.questions} />}
        <SubjectWorthBar
          bar={bar}
          isMuted={subject.notPlannedReason !== null}
          most={most}
          worth={worth}
        />
      </span>
    </ListRowLink>
  );
}

function SubjectRow({ href, isModule, sharedExams, showQuestions, subject }: SubjectRowProps) {
  const formatShare = useFormatProgressShare();
  const { bar, label } = useSubjectProgress({ isModule })(subject);
  const share = bar ? getSubjectShare(bar) : subject.preparation;

  return (
    <ListRowLink href={href}>
      <span
        className={cn(
          bar ? ROW_GRID_CLASS : NOTE_GRID_CLASS,
          showQuestions && QUESTIONS_COLUMNS_CLASS,
        )}
      >
        <SubjectName sharedExams={sharedExams} subject={subject} />
        {showQuestions && <SubjectQuestions questions={subject.questions} />}

        {bar ? (
          <>
            <CoverageBar {...bar} />
            {share !== null && (
              <ListRowTrailing className="@2xs/subjects:hidden">
                {formatShare(share)}
              </ListRowTrailing>
            )}
          </>
        ) : (
          <ListRowDescription
            className={cn(
              "text-end text-pretty wrap-anywhere @2xl/subjects:text-start",
              share === null && "@2xl/subjects:min-w-69",
            )}
          >
            {label}
          </ListRowDescription>
        )}
      </span>

      {share !== null && (
        <ListRowTrailing
          className={cn("w-10 shrink-0 justify-end", bar && "@max-2xs/subjects:hidden")}
        >
          {formatShare(share)}
        </ListRowTrailing>
      )}
    </ListRowLink>
  );
}

function useSectionTitle({ isModule, showWorth }: { isModule: boolean; showWorth: boolean }) {
  const t = useExtracted();

  if (isModule) {
    return t("Modules");
  }

  return showWorth
    ? t({
        description:
          "Title over an exam's subjects, each with a bar as long as the share of the exam it counts for.",
        message: "What each subject is worth",
      })
    : t("Subjects");
}

function getWorth({ displayWeight }: SyllabusSectionSubject): number {
  return (displayWeight?.percent ?? 0) / PERCENT;
}

export function SyllabusSection({
  subjectHref,
  syllabus,
}: {
  subjectHref: (key: string) => string;
  syllabus: SyllabusSectionView;
}) {
  const t = useExtracted();
  const isModule = namesModules(syllabus.goal.kind);
  const showWorth = syllabus.worthKnown === true;
  const title = useSectionTitle({ isModule, showWorth });
  const most = Math.max(...syllabus.subjects.map((subject) => getWorth(subject)));

  const showQuestions =
    syllabus.subjects.some(({ questions }) => (questions ?? 0) > 0) &&
    syllabus.subjects.every(
      ({ questions, writtenPart }) => writtenPart !== undefined || (questions ?? 0) > 0,
    );

  return (
    <PageSection
      aria-labelledby={SECTION_TITLE_ID}
      className="@container/subjects"
      data-slot="syllabus"
    >
      <PageSectionHeader>
        <PageSectionTitle id={SECTION_TITLE_ID}>{title}</PageSectionTitle>
        {/* An exam's bar is one fill, which needs no key. */}
        {isModule && <CoverageLegend />}
      </PageSectionHeader>

      <SharedExamsNote sharedExams={syllabus.sharedExams} />

      <SubjectGroups
        renderSubject={(subject) => {
          const worth = getWorth(subject);

          const row = {
            href: subjectHref(subject.key),
            isModule,
            sharedExams: syllabus.sharedExams,
            showQuestions,
            subject,
          };

          return showWorth && worth > 0 ? (
            <SubjectWorthRow {...row} most={most} worth={worth} />
          ) : (
            <SubjectRow {...row} />
          );
        }}
        syllabus={syllabus}
        titleId={SECTION_TITLE_ID}
      />

      {(syllabus.questionsSource || syllabus.courseWeights?.source) && (
        <QuietDisclosure
          label={t({
            description:
              "[citations] Opens where an exam's numbers come from, for someone who wants to check.",
            message: "Sources",
          })}
        >
          <div className="flex flex-col gap-2 pt-2">
            <QuestionsSourceNote source={syllabus.questionsSource} />
            <CourseWeightsNote subjects={syllabus.subjects} weights={syllabus.courseWeights} />
          </div>
        </QuietDisclosure>
      )}
    </PageSection>
  );
}
