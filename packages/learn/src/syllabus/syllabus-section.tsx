"use client";

import { hasSubjectPages } from "@zoonk/core/view-models/syllabus/subject-pages";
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
import { LeftOutTopicsLine } from "./left-out-topics";
import { namesModules } from "./names-modules";
import { SharedExamsNote, useAlsoIn } from "./shared-exams";
import { SubjectGroups } from "./subject-groups";
import { CourseWeightsNote, QuestionsSourceNote } from "./syllabus-notes";
import { type SyllabusSectionSubject, type SyllabusSectionView } from "./syllabus-section-view";
import { getSubjectShare, useSubjectProgress } from "./use-subject-progress";

const SECTION_TITLE_ID = "journey-syllabus-title";

export function hasSyllabusSection<Syllabus extends SyllabusSectionView>(
  syllabus: Syllabus | null,
): syllabus is Syllabus {
  return syllabus !== null && hasSubjectPages({ goalKind: syllabus.goal.kind, syllabus });
}

function useSectionTitle(syllabus: SyllabusSectionView): string {
  const t = useExtracted();
  return namesModules(syllabus.goal.kind) ? t("Modules") : t("Subjects");
}

/** From this width a row shows its exam's question count in a column of its own. */
const QUESTIONS_COLUMNS_CLASS = "@2xl/subjects:grid-cols-[minmax(0,1fr)_6.5rem_minmax(8rem,14rem)]";

/** One line a subject: its name, then its bar, so the bars sort the subjects by eye. */
const ROW_GRID_CLASS = cn(
  "grid min-h-11 min-w-0 flex-1 grid-cols-[minmax(0,1fr)_minmax(5rem,40%)] items-center gap-x-3.5 py-2",
  "@lg/subjects:grid-cols-[minmax(0,1fr)_minmax(7rem,14rem)]",
  QUESTIONS_COLUMNS_CLASS,
);

const SHARE_CLASS = "w-10 shrink-0 justify-end";

/** A module's bar holds what was studied and what was known; an exam's is one fill, which needs no key. */
function BarsMeaning({ syllabus }: { syllabus: SyllabusSectionView }) {
  return syllabus.goal.kind === "exam" ? null : <CoverageLegend />;
}

/**
 * How far into the subject, as its bar. One the plan leaves out is an empty dashed track, as the
 * phases the time can't reach are; its reason is on the subject's page and said aloud here.
 */
function SubjectMeter({
  notPlanned,
  progress,
}: {
  notPlanned: boolean;
  progress: ReturnType<ReturnType<typeof useSubjectProgress>>;
}) {
  if (progress.bar) {
    return <CoverageBar {...progress.bar} />;
  }

  if (notPlanned) {
    return (
      <span className="flex items-center">
        <span
          aria-hidden="true"
          className="border-foreground/35 rounded-meter h-1.5 w-full border border-dashed"
        />
        <span className="sr-only">{progress.label}</span>
      </span>
    );
  }

  return <ListRowDescription>{progress.label}</ListRowDescription>;
}

function SubjectRow({
  href,
  isModule,
  sharedExams,
  subject,
}: {
  href: string;
  isModule: boolean;
  sharedExams: SyllabusView["sharedExams"];
  subject: SyllabusSectionSubject;
}) {
  const formatShare = useFormatProgressShare();
  const questionCount = useExamQuestionCount();
  const progress = useSubjectProgress({ isModule })(subject);
  const alsoIn = useAlsoIn({ sharedExams, sharedWith: subject.sharedWith });
  const notPlanned = subject.notPlannedReason !== null;
  const share = progress.bar ? getSubjectShare(progress.bar) : subject.preparation;

  return (
    <ListRowLink href={href}>
      <span className={ROW_GRID_CLASS}>
        <span className="flex min-w-0 flex-col gap-0.5">
          <ListRowTitle className={cn("wrap-anywhere", notPlanned && "text-muted-foreground")}>
            {subject.shortName ?? subject.name}
          </ListRowTitle>

          {alsoIn && <ListRowDescription>{alsoIn}</ListRowDescription>}
          <LeftOutTopicsLine count={subject.leftOut.length} />
        </span>

        <span className="text-muted-foreground hidden text-right font-mono text-xs whitespace-nowrap tabular-nums @2xl/subjects:block">
          {subject.questions !== null && subject.questions > 0 && questionCount(subject.questions)}
        </span>

        <SubjectMeter notPlanned={notPlanned} progress={progress} />
      </span>

      <ListRowTrailing className={SHARE_CLASS}>
        {share !== null && formatShare(share)}
      </ListRowTrailing>
    </ListRowLink>
  );
}

export function SyllabusSection({
  subjectHref,
  syllabus,
}: {
  subjectHref: (key: string) => string;
  syllabus: SyllabusSectionView;
}) {
  const t = useExtracted();
  const title = useSectionTitle(syllabus);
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
        renderSubject={(subject) => (
          <SubjectRow
            href={subjectHref(subject.key)}
            isModule={isModule}
            sharedExams={syllabus.sharedExams}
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
