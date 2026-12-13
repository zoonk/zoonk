"use client";

import { type LanguageConversationView } from "@zoonk/core/language/conversations/conversation-contract";
import {
  type ExamSpeakingFeedbackView,
  type ExamTaskView,
  type SpeakingCriterionView,
} from "@zoonk/core/language/exam-speaking/speaking-contract";
import { cn } from "@zoonk/ui/lib/utils";
import { LightbulbIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { CHIP_CLASS } from "../../_components/chip";
import { Eyebrow } from "../../_components/eyebrow";
import { StepCard, StepDetail, StepHeader, StepTitle } from "../../_components/step-card";
import { type LearnBuddy } from "../../buddies/use-buddy-name";
import { type StoryBeat } from "../../session/story/story-beats";
import { CallNote } from "../conversation/call-note";
import { CallResultLink, CallResultSteps } from "../conversation/call-result-steps";
import { EstimateNote, ResultRow, ResultRows } from "../conversation/result-rows";
import { CriteriaDetails } from "./exam-speaking-criteria";
import {
  useCriterionGloss,
  useEstimateText,
  useStandingText,
  useTaskActivity,
} from "./exam-speaking-labels";
import { useExamTaskTitle } from "./exam-task-intro";

type Grade = ExamSpeakingFeedbackView["criteria"][number];
type GradedCriterion = { criterion: SpeakingCriterionView; grade: Grade };

function listCriteria({
  examTask,
  feedback,
}: {
  examTask: ExamTaskView;
  feedback: ExamSpeakingFeedbackView;
}): { criterion: SpeakingCriterionView; grade: Grade | null }[] {
  return examTask.criteria.map((criterion) => ({
    criterion,
    grade: feedback.criteria.find((item) => item.criterion === criterion.key) ?? null,
  }));
}

function isGraded(item: { grade: Grade | null }): item is GradedCriterion {
  return item.grade !== null;
}

function CriterionName({
  criterion,
  language,
}: {
  criterion: SpeakingCriterionView;
  language: string;
}) {
  const gloss = useCriterionGloss();

  return (
    <span className="flex min-w-0 flex-col">
      <span className="font-medium" data-slot="list-row-title">
        {gloss(criterion)}
      </span>
      {criterion.name.toLowerCase() !== gloss(criterion).toLowerCase() && (
        <span
          className="text-muted-foreground text-xs"
          data-slot="list-row-description"
          lang={language}
        >
          {criterion.name}
        </span>
      )}
    </span>
  );
}

function useLevelLine({ examTask }: { examTask: ExamTaskView }): string | null {
  const t = useExtracted();
  const bands = new Set(examTask.criteria.map((criterion) => criterion.levelBand));
  const [band] = bands;
  const numbered = examTask.criteria.every((criterion) => criterion.display === "band");

  if (!numbered || bands.size !== 1 || band === null || band === undefined) {
    return null;
  }

  return t("On these scales, {band} is the {level} level.", {
    band: String(band),
    level: examTask.level,
  });
}

function useEvidenceNotes({ feedback }: { feedback: ExamSpeakingFeedbackView | null }): string[] {
  const t = useExtracted();

  if (!feedback) {
    return [];
  }

  return [
    !feedback.heard && t("You typed your replies, so this estimate leaves out how you sound."),
    feedback.brief && t("You didn't say much, so this estimate is rough."),
  ].filter((note) => typeof note === "string");
}

function CriterionEstimate({
  focus,
  graded,
  level,
}: {
  focus: boolean;
  graded: GradedCriterion;
  level: string;
}) {
  const t = useExtracted();
  const estimateText = useEstimateText();
  const standingText = useStandingText();
  const { standing } = graded.grade;

  return (
    <span className="flex shrink-0 flex-col items-end">
      <span className="font-mono font-medium whitespace-nowrap tabular-nums">
        {estimateText(graded.grade.estimate)}
      </span>
      <span
        className={cn("text-xs", standing === "at" ? "text-success-text" : "text-muted-foreground")}
      >
        {standingText(standing, level)}
      </span>
      {focus && <span className={cn(CHIP_CLASS, "mt-1")}>{t("Focus")}</span>}
    </span>
  );
}

function CriteriaStep({
  conversation,
  examTask,
  feedback,
}: {
  conversation: LanguageConversationView;
  examTask: ExamTaskView;
  feedback: ExamSpeakingFeedbackView;
}) {
  const t = useExtracted();
  const title = useExamTaskTitle();
  const activity = useTaskActivity();

  return (
    <>
      <StepCard>
        <StepHeader>
          <Eyebrow>{title(examTask)}</Eyebrow>
          <StepTitle>{activity(examTask.task)}</StepTitle>
        </StepHeader>
        <ResultRows>
          {listCriteria({ examTask, feedback }).map((item) => (
            <ResultRow className="items-start" key={item.criterion.key}>
              <CriterionName criterion={item.criterion} language={conversation.targetLanguage} />
              {isGraded(item) ? (
                <CriterionEstimate
                  focus={item.criterion.key === feedback.focus}
                  graded={item}
                  level={examTask.level}
                />
              ) : (
                <span className="text-muted-foreground shrink-0 text-sm">{t("Not rated")}</span>
              )}
            </ResultRow>
          ))}
        </ResultRows>
      </StepCard>

      <EstimateNote>{t("An estimate, not an official score.")}</EstimateNote>
    </>
  );
}

function FocusStep({ focus }: { focus: GradedCriterion }) {
  const t = useExtracted();
  const gloss = useCriterionGloss();

  return (
    <>
      <StepCard>
        <StepHeader>
          <Eyebrow>{t("Work on this first")}</Eyebrow>
          <StepTitle>{gloss(focus.criterion)}</StepTitle>
          <StepDetail>{focus.grade.evidence}</StepDetail>
        </StepHeader>
      </StepCard>

      <CallNote>
        <LightbulbIcon aria-hidden="true" />
        <span>{focus.grade.tip}</span>
      </CallNote>
    </>
  );
}

function NoGradeStep() {
  const t = useExtracted();

  return (
    <StepCard>
      <StepTitle>{t("This task has no estimate")}</StepTitle>
    </StepCard>
  );
}

export function ExamSpeakingResult({
  ask,
  buddy,
  conversation,
  earned,
  examTask,
  exitHref,
  feedback,
  nextHref,
  nextTaskHref,
  replayHref,
  historyHref,
}: {
  ask: React.ReactNode;
  buddy: LearnBuddy | null | undefined;
  conversation: LanguageConversationView;
  /** What the call earned, one screen each after its result. */
  earned: readonly StoryBeat[];
  examTask: ExamTaskView;
  exitHref: string;
  feedback: ExamSpeakingFeedbackView | null;
  nextHref: string;
  nextTaskHref: string | null;
  replayHref?: string;
  historyHref?: string;
}) {
  const t = useExtracted();
  const language = conversation.targetLanguage;
  const scale = useLevelLine({ examTask });
  const notes = useEvidenceNotes({ feedback });
  const criteria = feedback ? listCriteria({ examTask, feedback }) : [];
  const graded = criteria.filter((item) => isGraded(item));
  const focus = graded.find(({ criterion }) => criterion.key === feedback?.focus);

  const steps =
    feedback && graded.length > 0
      ? [
          {
            content: (
              <CriteriaStep conversation={conversation} examTask={examTask} feedback={feedback} />
            ),
            id: "criteria",
          },
          focus && {
            content: <FocusStep focus={focus} />,
            id: "focus",
            title: t("Work on this first"),
          },
        ].filter((item) => item !== undefined)
      : [{ content: <NoGradeStep />, id: "noGrade" }];

  return (
    <CallResultSteps
      ask={ask}
      buddy={buddy}
      earned={earned}
      exitHref={exitHref}
      nextHref={nextHref}
      nextTaskHref={nextTaskHref}
      steps={steps}
    >
      {historyHref && <CallResultLink href={historyHref}>{t("Your calls")}</CallResultLink>}
      {replayHref && <CallResultLink href={replayHref}>{t("Try again")}</CallResultLink>}
      {graded.length > 0 && (
        <CriteriaDetails
          notes={notes}
          scale={scale}
          graded={graded}
          language={language}
          level={examTask.level}
        />
      )}
    </CallResultSteps>
  );
}
