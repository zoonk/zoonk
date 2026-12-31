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
import { getSubjectShare, useSubjectProgress } from "./use-subject-progress";

const SECTION_TITLE_ID = "syllabus-title";
const PERCENT = 100;

/** From this width a row shows its exam's question count in a column of its own. */
const QUESTIONS_COLUMNS_CLASS = "@2xl/subjects:grid-cols-[minmax(0,1fr)_6.5rem_minmax(8rem,14rem)]";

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

type RowProps = {
  href: string;
  sharedExams: SyllabusView["sharedExams"];
  showQuestions: boolean;
  subject: SyllabusSectionSubject;
};

/** Its name, how much of the exam it's worth once the exam says so, and the other exams it's in. */
function SubjectName({
  sharedExams,
  subject,
  worth,
}: Pick<RowProps, "sharedExams" | "subject"> & { worth: number }) {
  const formatShare = useFormatProgressShare();
  const alsoIn = useAlsoIn({ sharedExams, sharedWith: subject.sharedWith });

  return (
    <span className="flex min-w-0 flex-col gap-0.5 @max-2xs/subjects:col-span-full">
      <ListRowTitle
        className={cn("wrap-anywhere", subject.notPlannedReason && "text-muted-foreground")}
      >
        {subject.shortName ?? subject.name}
        {worth > 0 && (
          <span className="text-muted-foreground ms-2 font-mono text-xs whitespace-nowrap tabular-nums">
            {formatShare(worth)}
          </span>
        )}
      </ListRowTitle>

      {alsoIn && <ListRowDescription>{alsoIn}</ListRowDescription>}
    </span>
  );
}

function SubjectQuestions({ subject: { questions } }: Pick<RowProps, "subject">) {
  const questionCount = useExamQuestionCount();

  return (
    <span className="text-muted-foreground hidden text-right text-xs tabular-nums @2xl/subjects:block">
      {questions !== null && questions > 0 && questionCount(questions)}
    </span>
  );
}

/** The bar is as long as what the subject is worth, and blue as far as the learner is ready in it. */
function WorthRow({
  href,
  length,
  showQuestions,
  subject,
  worth,
  ...row
}: RowProps & { length: number; worth: number }) {
  const t = useExtracted();
  const formatShare = useFormatProgressShare();
  const preparation = subject.preparation ?? 0;

  return (
    <ListRowLink href={href}>
      <span className={cn(ROW_GRID_CLASS, showQuestions && QUESTIONS_COLUMNS_CLASS)}>
        <SubjectName subject={subject} worth={worth} {...row} />
        {showQuestions && <SubjectQuestions subject={subject} />}

        <span
          className="min-w-1.5 @max-2xs/subjects:col-span-full"
          style={{ width: `${length * PERCENT}%` }}
        >
          <CoverageBar studied={preparation} />
          <span className="sr-only">
            {t({
              description:
                "Read aloud on an exam's subject, after how much of the exam it's worth: how ready the learner is in it, as a percent.",
              message: "Your preparation: {share}",
              values: { share: formatShare(preparation) },
            })}
          </span>
        </span>
      </span>
    </ListRowLink>
  );
}

function SubjectRow({
  href,
  isModule,
  showQuestions,
  subject,
  worth,
  ...row
}: RowProps & { isModule: boolean; worth: number }) {
  const formatShare = useFormatProgressShare();
  const progress = useSubjectProgress({ isModule })(subject);
  const share = progress.bar ? getSubjectShare(progress.bar) : subject.preparation;

  return (
    <ListRowLink href={href}>
      <span
        className={cn(
          progress.bar ? ROW_GRID_CLASS : NOTE_GRID_CLASS,
          showQuestions && QUESTIONS_COLUMNS_CLASS,
        )}
      >
        <SubjectName subject={subject} worth={worth} {...row} />
        {showQuestions && <SubjectQuestions subject={subject} />}

        {progress.bar ? (
          <>
            <CoverageBar {...progress.bar} />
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
            {progress.label}
          </ListRowDescription>
        )}
      </span>

      {share !== null && (
        <ListRowTrailing
          className={cn("w-10 shrink-0 justify-end", progress.bar && "@max-2xs/subjects:hidden")}
        >
          {formatShare(share)}
        </ListRowTrailing>
      )}
    </ListRowLink>
  );
}

function getWorth({ displayWeight }: SyllabusSectionSubject): number {
  return (displayWeight?.percent ?? 0) / PERCENT;
}

function useSectionTitle({ isModule, worthKnown }: { isModule: boolean; worthKnown: boolean }) {
  const t = useExtracted();

  if (isModule) {
    return t("Modules");
  }

  return worthKnown
    ? t({
        description:
          "Title over an exam's subjects: each row says what share of the exam it counts for, and its bar is that long.",
        message: "What each subject is worth",
      })
    : t("Subjects");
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
  const worthKnown = syllabus.worthKnown === true;
  const title = useSectionTitle({ isModule, worthKnown });
  const heaviest = Math.max(...syllabus.subjects.map((subject) => getWorth(subject)));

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
          const worth = worthKnown ? getWorth(subject) : 0;

          const row = {
            href: subjectHref(subject.key),
            sharedExams: syllabus.sharedExams,
            showQuestions,
            subject,
            worth,
          };

          return worth > 0 && !subject.notPlannedReason ? (
            <WorthRow {...row} length={worth / heaviest} />
          ) : (
            <SubjectRow {...row} isModule={isModule} />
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
