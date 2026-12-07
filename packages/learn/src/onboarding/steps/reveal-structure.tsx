"use client";

import { type PlanPhaseView } from "@zoonk/core/plans/plan-view-contract";
import {
  type SyllabusSubject,
  type SyllabusView,
} from "@zoonk/core/view-models/syllabus/syllabus-contract";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  FoldChevron,
} from "@zoonk/ui/components/collapsible";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { useId } from "react";
import {
  LIST_ROW_INTERACTIVE_CLASS,
  ListRow,
  ListRowBody,
  ListRowChevronSpace,
  ListRowContent,
  ListRowDescription,
  ListRowTitle,
  ListRowTrailing,
  ROW_FOLD_CLASS,
} from "../../_components/list-group";
import { PageSection, PageSectionHeader, PageSectionTitle } from "../../_components/page";
import { useExamQuestionCount } from "../../exam/use-exam-question-count";
import { FoldedNames, getListedChapters, useChapterTitle } from "../../journey/journey-chapters";
import {
  PATH_ROW_CLASS,
  PATH_ROW_LEADING_CLASS,
  PathRowBody,
} from "../../journey/journey-phase-events";
import { PhaseTitleText, usePhaseRowName } from "../../journey/path-phase-row";
import {
  PhaseNode,
  RailProvider,
  findPlacePhase,
  railProps,
  usePhaseRail,
} from "../../journey/rail";
import { usePlanScreen } from "../../plan/plan-context";
import { LeftOutTopicsLine } from "../../syllabus/left-out-topics";
import { namesModules } from "../../syllabus/names-modules";
import { SubjectGroups } from "../../syllabus/subject-groups";
import { hasSyllabusSection } from "../../syllabus/syllabus-section";
import { useNotPlannedReason } from "../../syllabus/topic-note";

/** "3 chapters" under a phase or a subject: what its fold names. */
function useChapterCount() {
  const t = useExtracted();

  return (count: number) => t("{count, plural, one {# chapter} other {# chapters}}", { count });
}

function PhaseRow({ edge, phase }: { edge?: "end" | "start"; phase: PlanPhaseView }) {
  const phaseRowName = usePhaseRowName();
  const chapterTitle = useChapterTitle();
  const chapterCount = useChapterCount();
  const rail = railProps(usePhaseRail(phase), edge);
  const names = getListedChapters(phase.chapters).map((chapter) => chapterTitle(chapter));

  const row = (
    <>
      <span className={PATH_ROW_LEADING_CLASS} data-slot="path-row-mark">
        <PhaseNode state={phase.state} />
      </span>
      <PathRowBody>
        <span className="font-medium">
          <PhaseTitleText name={phaseRowName(phase)} />
        </span>
        {names.length > 0 && (
          <span className="text-muted-foreground text-sm">{chapterCount(names.length)}</span>
        )}
        <LeftOutTopicsLine count={phase.leftOut.length} />
      </PathRowBody>
    </>
  );

  if (names.length === 0) {
    return (
      <div className={PATH_ROW_CLASS} data-slot="path-row" {...rail}>
        {row}
      </div>
    );
  }

  return (
    <Collapsible>
      <CollapsibleTrigger
        className={cn(PATH_ROW_CLASS, "hover:bg-muted/70")}
        data-slot="path-row"
        {...rail}
      >
        {row}
        <FoldChevron />
      </CollapsibleTrigger>

      <CollapsibleContent>
        <FoldedNames names={names} />
      </CollapsibleContent>
    </Collapsible>
  );
}

function getEdge({ position, total }: { position: number; total: number }) {
  if (position === 0) {
    return "start";
  }

  return position === total - 1 ? "end" : undefined;
}

function RevealPath() {
  const t = useExtracted();
  const titleId = useId();
  const { plan } = usePlanScreen();

  if (plan.phases.length === 0) {
    return null;
  }

  return (
    <PageSection aria-labelledby={titleId} data-slot="reveal-structure">
      <PageSectionHeader className="sr-only">
        <PageSectionTitle id={titleId}>{t("Your path")}</PageSectionTitle>
      </PageSectionHeader>

      <RailProvider value={{ place: findPlacePhase(plan.phases) }}>
        <ol className="flex flex-col" data-slot="journey-path-list">
          {plan.phases.map((phase, position) => (
            <li key={phase.index}>
              <PhaseRow edge={getEdge({ position, total: plan.phases.length })} phase={phase} />
            </li>
          ))}
        </ol>
      </RailProvider>
    </PageSection>
  );
}

/** What a subject's fold names: its topics, else its chapters. */
function getSubjectNames(subject: SyllabusSubject): string[] {
  return subject.topics.length > 0
    ? subject.topics.map((topic) => topic.name)
    : subject.chapters.map((chapter) => chapter.title);
}

/**
 * The learner's own choices about a subject say why it isn't planned; lessons still being written
 * aren't the learner's business on a plan made a minute ago.
 */
function useSubjectLine({ isModule }: { isModule: boolean }) {
  const t = useExtracted();
  const reasonText = useNotPlannedReason({ isModule });
  const chapterCount = useChapterCount();

  return function subjectLine(subject: SyllabusSubject): string | null {
    if (subject.notPlannedReason && subject.notPlannedReason !== "missing") {
      return reasonText(subject.notPlannedReason);
    }

    if (subject.topics.length > 0) {
      return t("{total, plural, one {# topic} other {# topics}}", { total: subject.topics.length });
    }

    return subject.chapters.length > 0 ? chapterCount(subject.chapters.length) : null;
  };
}

function SubjectRow({ isModule, subject }: { isModule: boolean; subject: SyllabusSubject }) {
  const questionCount = useExamQuestionCount();
  const subjectLine = useSubjectLine({ isModule });
  const line = subjectLine(subject);
  const names = [...getSubjectNames(subject), ...subject.leftOut];
  const notPlanned = subject.notPlannedReason !== null && subject.notPlannedReason !== "missing";

  const row = (
    <ListRowBody>
      <ListRowContent>
        <ListRowTitle className={cn("wrap-anywhere", notPlanned && "text-muted-foreground")}>
          {subject.shortName}
        </ListRowTitle>
        {line && <ListRowDescription>{line}</ListRowDescription>}
        <LeftOutTopicsLine count={subject.leftOut.length} />
      </ListRowContent>
      <ListRowTrailing className="hidden empty:hidden @lg/structure:flex">
        {subject.questions !== null && subject.questions > 0 && questionCount(subject.questions)}
      </ListRowTrailing>
    </ListRowBody>
  );

  if (names.length === 0) {
    return (
      <ListRow>
        {row}
        <ListRowChevronSpace />
      </ListRow>
    );
  }

  return (
    <Collapsible>
      <CollapsibleTrigger className={LIST_ROW_INTERACTIVE_CLASS}>
        {row}
        <FoldChevron />
      </CollapsibleTrigger>

      <CollapsibleContent className={ROW_FOLD_CLASS}>
        <FoldedNames names={names} />
      </CollapsibleContent>
    </Collapsible>
  );
}

function RevealSubjects({ syllabus }: { syllabus: SyllabusView }) {
  const t = useExtracted();
  const titleId = useId();
  const isModule = namesModules(syllabus.goal.kind);

  return (
    <PageSection
      aria-labelledby={titleId}
      className="@container/structure"
      data-slot="reveal-structure"
    >
      <PageSectionHeader>
        <PageSectionTitle id={titleId}>{isModule ? t("Modules") : t("Subjects")}</PageSectionTitle>
      </PageSectionHeader>

      <SubjectGroups
        renderSubject={(subject) => <SubjectRow isModule={isModule} subject={subject} />}
        syllabus={syllabus}
        titleId={titleId}
      />
    </PageSection>
  );
}

/**
 * Everything the plan holds, in the groups the Plan page shows it in: an exam's subjects, or the
 * path's phases. Each group opens to the names it holds, and nothing here leaves the screen or
 * looks like it would: changing the plan is the readouts above.
 */
export function RevealStructure({ syllabus }: { syllabus: SyllabusView | null }) {
  return hasSyllabusSection(syllabus) ? <RevealSubjects syllabus={syllabus} /> : <RevealPath />;
}
