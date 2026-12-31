"use client";

import { type SyllabusView } from "@zoonk/core/view-models/syllabus/syllabus-contract";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { CoverageBar, CoverageLegend, PreparationLegend } from "../_components/coverage-bar";
import {
  ListRowDescription,
  ListRowLeading,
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

/** What a subject counts for on its exam, as the number that leads its row. */
function SubjectWorth({
  subject: { displayWeight, notPlannedReason },
}: {
  subject: SyllabusSectionSubject;
}) {
  const formatShare = useFormatProgressShare();
  const worth = (displayWeight?.percent ?? 0) / PERCENT;

  return (
    <ListRowLeading
      className={cn(
        "w-8 justify-end font-mono text-xs tabular-nums",
        notPlannedReason && "text-muted-foreground",
      )}
    >
      <span>{worth > 0 && formatShare(worth)}</span>
    </ListRowLeading>
  );
}

/** One number a row: the meter's own, unless what the subject is worth already leads it. */
function SubjectMeter({ bar, share }: { bar: SubjectBar; share: number | null }) {
  const t = useExtracted();
  const formatShare = useFormatProgressShare();

  if (share !== null) {
    return (
      <>
        <CoverageBar {...bar} />
        <ListRowTrailing className="@2xs/subjects:hidden">{formatShare(share)}</ListRowTrailing>
      </>
    );
  }

  return (
    <span className="@max-2xs/subjects:col-span-full">
      <CoverageBar {...bar} />
      <span className="sr-only">
        {t({
          description:
            "Read aloud on an exam's subject, after how much of the exam it's worth: how ready the learner is in it, as a percent.",
          message: "Your preparation: {share}",
          values: { share: formatShare(bar.studied) },
        })}
      </span>
    </span>
  );
}

function SubjectName({
  sharedExams,
  subject,
}: {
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
    </span>
  );
}

function SubjectRow({
  href,
  isModule,
  sharedExams,
  showQuestions,
  showWorth,
  subject,
}: {
  href: string;
  isModule: boolean;
  sharedExams: SyllabusView["sharedExams"];
  showQuestions: boolean;
  showWorth: boolean;
  subject: SyllabusSectionSubject;
}) {
  const formatShare = useFormatProgressShare();
  const questionCount = useExamQuestionCount();
  const { bar, label } = useSubjectProgress({ isModule })(subject);

  const leads = showWorth && subject.displayWeight !== null;
  const measured = bar ? getSubjectShare(bar) : subject.preparation;
  const share = leads && bar ? null : measured;

  return (
    <ListRowLink href={href}>
      {leads && <SubjectWorth subject={subject} />}

      <span
        className={cn(
          bar ? ROW_GRID_CLASS : NOTE_GRID_CLASS,
          showQuestions && QUESTIONS_COLUMNS_CLASS,
        )}
      >
        <SubjectName sharedExams={sharedExams} subject={subject} />

        {showQuestions && (
          <span className="text-muted-foreground hidden text-right text-xs tabular-nums @2xl/subjects:block">
            {subject.questions !== null &&
              subject.questions > 0 &&
              questionCount(subject.questions)}
          </span>
        )}

        {bar ? (
          <SubjectMeter bar={bar} share={share} />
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
          "Title over an exam's subjects: each row leads with the share of the exam it counts for.",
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
  const showWorth = syllabus.worthKnown === true;
  const title = useSectionTitle({ isModule, showWorth });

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
        {isModule && <CoverageLegend />}
        {!isModule && showWorth && <PreparationLegend />}
      </PageSectionHeader>

      <SharedExamsNote sharedExams={syllabus.sharedExams} />

      <SubjectGroups
        renderSubject={(subject) => (
          <SubjectRow
            href={subjectHref(subject.key)}
            isModule={isModule}
            sharedExams={syllabus.sharedExams}
            showQuestions={showQuestions}
            showWorth={showWorth}
            subject={subject}
          />
        )}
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
