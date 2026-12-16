"use client";

import { type ExamChoiceView } from "@zoonk/core/exams/choices/exam-choice-contract";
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
import { writtenTaskFacts } from "../writing/written-task-facts";
import { namesModules } from "./names-modules";
import { SharedExamsNote, useAlsoIn } from "./shared-exams";
import { SubjectGroups } from "./subject-groups";
import { findWrittenSubject } from "./subject-written-score";
import { CourseWeightsNote, QuestionsSourceNote } from "./syllabus-notes";
import { type SyllabusSectionSubject, type SyllabusSectionView } from "./syllabus-section-view";
import { type SyllabusView } from "./syllabus-types";
import { getSubjectShare, useSubjectProgress } from "./use-subject-progress";

const SECTION_TITLE_ID = "journey-syllabus-title";

function useSectionTitle(syllabus: SyllabusSectionView): string {
  const t = useExtracted();
  return namesModules(syllabus.goal.kind) ? t("Modules") : t("Subjects");
}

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

/** A module's bar holds what was studied and what was known; an exam's is one fill, which needs no key. */
function BarsMeaning({ syllabus }: { syllabus: SyllabusSectionView }) {
  return syllabus.goal.kind === "exam" ? null : <CoverageLegend />;
}

function SubjectRow({
  href,
  isModule,
  sharedExams,
  showQuestions,
  subject,
  practice,
}: {
  href: string;
  isModule: boolean;
  sharedExams: SyllabusView["sharedExams"];
  showQuestions: boolean;
  subject: SyllabusSectionSubject;
  practice: SyllabusView["writtenPractice"];
}) {
  const formatShare = useFormatProgressShare();
  const questionCount = useExamQuestionCount();
  const progress = useSubjectProgress({ isModule })(subject);
  const alsoIn = useAlsoIn({ sharedExams, sharedWith: subject.sharedWith });

  const tasks =
    subject.questions === null
      ? writtenTaskFacts(findWrittenSubject({ practice, subject })?.tasks).join(" · ")
      : null;

  const notPlanned = subject.notPlannedReason !== null;
  const share = progress.bar ? getSubjectShare(progress.bar) : subject.preparation;

  return (
    <ListRowLink href={href}>
      <span
        className={cn(
          progress.bar ? ROW_GRID_CLASS : NOTE_GRID_CLASS,
          showQuestions && QUESTIONS_COLUMNS_CLASS,
        )}
      >
        <span className="flex min-w-0 flex-col gap-0.5 @max-2xs/subjects:col-span-full">
          <ListRowTitle className={cn("wrap-anywhere", notPlanned && "text-muted-foreground")}>
            {subject.shortName ?? subject.name}
          </ListRowTitle>

          {tasks && <ListRowDescription>{tasks}</ListRowDescription>}
          {alsoIn && <ListRowDescription>{alsoIn}</ListRowDescription>}
        </span>

        {showQuestions && (
          <span className="text-muted-foreground hidden text-right text-xs tabular-nums @2xl/subjects:block">
            {subject.questions !== null &&
              subject.questions > 0 &&
              questionCount(subject.questions)}
          </span>
        )}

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

export function SyllabusSection({
  choices,
  subjectHref,
  syllabus,
}: {
  choices: readonly ExamChoiceView[];
  subjectHref: (key: string) => string;
  syllabus: SyllabusSectionView;
}) {
  const t = useExtracted();
  const title = useSectionTitle(syllabus);

  const showQuestions =
    syllabus.subjects.some(({ questions }) => (questions ?? 0) > 0) &&
    syllabus.subjects.every(
      ({ questions, writtenPart }) => writtenPart !== undefined || (questions ?? 0) > 0,
    );

  const isModule = namesModules(syllabus.goal.kind);

  return (
    <PageSection
      aria-labelledby={SECTION_TITLE_ID}
      className="@container/subjects"
      data-slot="syllabus"
    >
      <PageSectionHeader>
        <PageSectionTitle id={SECTION_TITLE_ID}>{title}</PageSectionTitle>
        <BarsMeaning syllabus={syllabus} />
      </PageSectionHeader>

      <SharedExamsNote sharedExams={syllabus.sharedExams} />

      <SubjectGroups
        choices={choices}
        renderSubject={(subject) => (
          <SubjectRow
            href={subjectHref(subject.key)}
            isModule={isModule}
            practice={syllabus.writtenPractice}
            sharedExams={syllabus.sharedExams}
            showQuestions={showQuestions}
            subject={subject}
          />
        )}
        syllabus={syllabus}
        titleId={SECTION_TITLE_ID}
      />

      {(syllabus.questionsSource || syllabus.courseWeights?.source) && (
        <QuietDisclosure label={t("Sources")}>
          <div className="flex flex-col gap-2 pt-2">
            <QuestionsSourceNote source={syllabus.questionsSource} />
            <CourseWeightsNote subjects={syllabus.subjects} weights={syllabus.courseWeights} />
          </div>
        </QuietDisclosure>
      )}
    </PageSection>
  );
}
