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
import { Eyebrow } from "../../_components/eyebrow";
import { StepCard, StepDetail, StepHeader, StepTitle } from "../../_components/step-card";
import { Steps, type StepsItem } from "../../_components/steps";
import { useSentenceSpace } from "../../_utils/locale";
import { type LearnBuddy } from "../../buddies/use-buddy-name";
import { ResultStory } from "../../session/story/result-story";
import { type StoryBeat } from "../../session/story/story-beats";
import { TaskMainLink } from "../../shell/task-frame";
import { CallNote } from "../conversation/call-note";
import { ResultRow, ResultRows } from "../conversation/result-rows";
import { TryCallAgain } from "../conversation/try-call-again";
import { type CallStartOutcome } from "../conversation/use-call-start";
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

function CriterionEstimate({ graded, level }: { graded: GradedCriterion; level: string }) {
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
  const space = useSentenceSpace();

  const typedNote = examTask.criteria.some((item) => item.voiceOnly && item.key === "fluency")
    ? t("You typed all your answers, so we didn't score fluency.")
    : t("You typed all your answers, so we didn't score pronunciation.");

  const note = feedback.brief
    ? t("Your answers were short, so this is a rough estimate, not an official score.")
    : t("An estimate, not an official score.");

  return (
    <StepCard>
      <StepHeader>
        <Eyebrow>{title(examTask)}</Eyebrow>
        <StepTitle>{activity(examTask.task)}</StepTitle>
        <StepDetail>{feedback.heard ? note : [typedNote, note].join(space)}</StepDetail>
      </StepHeader>
      <ResultRows>
        {listCriteria({ examTask, feedback }).map((item) => (
          <ResultRow key={item.criterion.key}>
            <CriterionName criterion={item.criterion} language={conversation.targetLanguage} />
            {isGraded(item) ? (
              <CriterionEstimate graded={item} level={examTask.level} />
            ) : (
              <span className="text-muted-foreground shrink-0 text-sm">{t("Not rated")}</span>
            )}
          </ResultRow>
        ))}
      </ResultRows>
    </StepCard>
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
  onTryAgain,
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
  onTryAgain: (() => Promise<CallStartOutcome>) | null;
}) {
  const t = useExtracted();
  const language = conversation.targetLanguage;
  const criteria = feedback ? listCriteria({ examTask, feedback }) : [];
  const graded = criteria.filter((item) => isGraded(item));
  const focus = graded.find(({ criterion }) => criterion.key === feedback?.focus);

  const items: StepsItem[] =
    feedback && graded.length > 0
      ? [
          {
            content: (
              <CriteriaStep conversation={conversation} examTask={examTask} feedback={feedback} />
            ),
            id: "criteria",
          },
          focus && { content: <FocusStep focus={focus} />, id: "focus" },
        ].filter((item) => item !== undefined)
      : [{ content: <NoGradeStep />, id: "noGrade" }];

  const wayOn = nextTaskHref ? (
    <TaskMainLink href={nextTaskHref}>{t("Next task")}</TaskMainLink>
  ) : (
    <TaskMainLink href={nextHref}>{t("Continue")}</TaskMainLink>
  );

  return (
    <ResultStory buddy={buddy} earned={earned} exitHref={exitHref} wayOn={wayOn}>
      {(page) => (
        <Steps
          after={page.after}
          ask={ask}
          exitHref={exitHref}
          finalAction={page.next ?? wayOn}
          finalSecondAction={
            <>
              {onTryAgain && (
                <TryCallAgain
                  hint={t("Your task opens as soon as its card is ready.")}
                  kind="examSpeaking"
                  onTryAgain={onTryAgain}
                >
                  {t("Try again")}
                </TryCallAgain>
              )}
              {graded.length > 0 && (
                <CriteriaDetails graded={graded} language={language} examTask={examTask} />
              )}
            </>
          }
          items={items}
          startAtEnd={page.startAtEnd}
        />
      )}
    </ResultStory>
  );
}
