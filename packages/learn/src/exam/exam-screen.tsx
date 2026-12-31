"use client";

import { type ExamView } from "@zoonk/core/exams/view/exam-view-contract";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { buttonVariants } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { CalendarDaysIcon, ScaleIcon, TimerIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useEffect, useRef } from "react";
import { DetailContent, DetailLayout } from "../_components/detail-page";
import { ListGroup, ListRowIcon } from "../_components/list-group";
import { SheetRow } from "../_components/sheet-row";
import { ReportProblemMenu } from "../feedback/content-feedback-menu";
import { SpeakingPaperSection } from "../language/exam-speaking/speaking-paper-section";
import { SpeakingMockCard } from "../language/progress/speaking-mock-card";
import { LearnLink } from "../learn-link";
import { NoticeDatesCard } from "../plan/notice-day";
import { LearnPageBar, LearnTitleEnd } from "../shell/learn-bar";
import { SyllabusSection } from "../syllabus/syllabus-section";
import { type SyllabusSectionView } from "../syllabus/syllabus-section-view";
import { ExamChecklist } from "./exam-checklist";
import { type ExamActions, type ExamHrefs, ExamScreenContext, useExamScreen } from "./exam-context";
import { ExamFormatList, useExamFormatRow } from "./exam-format-section";
import { ExamHero } from "./exam-hero";
import { ExamMapSection } from "./exam-map-section";
import { ExamPreparation, type ExamPreparationView } from "./exam-preparation";
import { ExamResultSection } from "./exam-result-section";
import { ExamScoringList, useExamScoringRow } from "./exam-scoring-section";
import { ExamSubjects } from "./exam-subjects";
import { MockColumns, MockColumnsChart, hasMockColumns } from "./mock-columns";

export type { ExamActions, ExamHrefs } from "./exam-context";
export type { ExamPreparationView } from "./exam-preparation";

/** The exam page's "…", in its bar and its placeholder's, so the bar's row is there from the start. */
export function ExamOptionsMenu() {
  const t = useExtracted();
  return <ReportProblemMenu label={t("Exam options")} screen="exam" />;
}

function ExamBar() {
  const { exam, hrefs } = useExamScreen();

  return (
    <LearnPageBar back={{ href: hrefs.back }} listed="learner" title={exam.examName}>
      <ExamOptionsMenu />
    </LearnPageBar>
  );
}

function ExamNoticeDay() {
  const { actions, exam } = useExamScreen();

  return (
    <NoticeDatesCard
      noSitting={exam.noSitting}
      noticeDay={exam.noticeDay}
      onUse={actions.setDate}
    />
  );
}

/** The day before, on the day and after it, the exam leads the page and a mock exam is one row. */
function isLastDays(stage: ExamView["stage"]): boolean {
  return stage === "dayBefore" || stage === "examDay" || stage === "afterExam";
}

/** The day before and on the day, the page is what to bring. */
function ExamMoment() {
  const { exam } = useExamScreen();

  return exam.stage === "dayBefore" || exam.stage === "examDay" ? (
    <ExamChecklist items={exam.checklist} tools={exam.tools} />
  ) : null;
}

function MocksRow({ entry }: { entry: boolean }) {
  const t = useExtracted();
  const { exam, hrefs } = useExamScreen();

  if (!hasMockColumns(exam) && !entry) {
    return null;
  }

  return (
    <SheetRow
      icon={
        <ListRowIcon>
          <TimerIcon />
        </ListRowIcon>
      }
      title={t("Mock exams")}
      trailing={
        exam.mocks.length > 0
          ? t({
              description:
                "[mock-exam-count] How many mock exams the learner has taken, beside the Mock exams row.",
              message: "{count, plural, one {# taken} other {# taken}}",
              values: { count: exam.mocks.length },
            })
          : null
      }
    >
      <div className="flex flex-col gap-6">
        {hasMockColumns(exam) && <MockColumnsChart exam={exam} />}
        {entry && (
          <LearnLink
            className={cn(buttonVariants({ size: "sm", variant: "outline" }), "self-start")}
            href={hrefs.newMock}
          >
            {t({
              description: "Opens the mock exam chooser, from the exam page.",
              message: "New mock exam",
            })}
          </LearnLink>
        )}
      </div>
    </SheetRow>
  );
}

function ExamAbout({
  entry,
  lastDays,
  preparation,
  syllabus,
}: {
  entry: boolean;
  lastDays: boolean;
  preparation: ExamPreparationView | null;
  syllabus: SyllabusSectionView | null;
}) {
  const format = useExamFormatRow();
  const scoring = useExamScoringRow();

  return (
    <ListGroup data-slot="exam-about">
      {preparation && <ExamPreparation syllabus={syllabus} view={preparation} />}
      {lastDays && <MocksRow entry={entry} />}
      {format && !lastDays && (
        <SheetRow
          icon={
            <ListRowIcon>
              <CalendarDaysIcon />
            </ListRowIcon>
          }
          title={format.title}
          trailing={format.trailing}
        >
          <ExamFormatList />
        </SheetRow>
      )}
      {scoring && (
        <SheetRow
          icon={
            <ListRowIcon>
              <ScaleIcon />
            </ListRowIcon>
          }
          title={scoring.title}
        >
          <ExamScoringList />
        </SheetRow>
      )}
    </ListGroup>
  );
}

function ExamSpeaking({ opens }: { opens: boolean }) {
  const { exam } = useExamScreen();
  const landing = useRef<HTMLDivElement>(null);

  // After mount, so the router's own scroll for the navigation has already run.
  useEffect(() => {
    if (opens) {
      landing.current?.scrollIntoView({ block: "start" });
    }
  }, [opens]);

  if (!exam.speaking && !exam.speakingMock) {
    return null;
  }

  return (
    <div className="scroll-mt-24" ref={landing}>
      <ExamSpeakingContent />
    </div>
  );
}

function ExamSpeakingContent() {
  const { exam, hrefs, openSpeakingTask } = useExamScreen();

  if (exam.speaking) {
    return (
      <SpeakingPaperSection
        key={openSpeakingTask}
        taskHref={hrefs.callTask}
        openTask={openSpeakingTask}
        paper={exam.speaking}
        resultHref={hrefs.examTask}
      />
    );
  }

  if (!exam.speakingMock) {
    return null;
  }

  return (
    <SpeakingMockCard
      exam={exam.speakingMock}
      href={hrefs.speakingMock}
      paused={exam.speakingMockPaused}
    />
  );
}

export function ExamScreen({
  actions,
  exam,
  hrefs,
  mockAction = null,
  opensAt = null,
  openSpeakingTask = null,
  preparation,
  syllabus,
}: {
  actions: ExamActions;
  exam: ExamView;
  hrefs: ExamHrefs;
  mockAction?: React.ReactNode;
  /** The section the page was opened at, scrolled into view. */
  opensAt?: "speaking" | null;
  openSpeakingTask?: string | null;
  /** How ready the learner is; null before there's anything to measure. */
  preparation: ExamPreparationView | null;
  /** The exam's subjects, each to its own page; null while the plan is being made. */
  syllabus: SyllabusSectionView | null;
}) {
  const t = useExtracted();
  const lastDays = isLastDays(exam.stage);
  const barAction = lastDays ? null : mockAction;

  return (
    <ExamScreenContext value={{ actions, exam, hrefs, openSpeakingTask }}>
      <DetailLayout
        aside={
          <div className="flex flex-col gap-8">
            {!lastDays && <ExamSubjects />}
            <ExamAbout
              entry={lastDays && mockAction !== null}
              lastDays={lastDays}
              preparation={preparation}
              syllabus={syllabus}
            />
          </div>
        }
        asideLabel={t("About the exam")}
        bar={<ExamBar />}
        bottomBar={
          barAction && (
            <BottomBar>
              <BottomBarActions>{barAction}</BottomBarActions>
            </BottomBar>
          )
        }
        data-slot="exam-screen"
      >
        <ExamHero
          titleEnd={
            <LearnTitleEnd>
              <ExamOptionsMenu />
            </LearnTitleEnd>
          }
        />

        <DetailContent>
          <ExamNoticeDay />
          <ExamMoment />
          <ExamResultSection />
          {!lastDays && <MockColumns />}
          {syllabus && <SyllabusSection subjectHref={hrefs.subject} syllabus={syllabus} />}
          {exam.format.length === 0 && <ExamMapSection />}
          <ExamSpeaking opens={opensAt === "speaking"} />
        </DetailContent>
      </DetailLayout>
    </ExamScreenContext>
  );
}
