"use client";

import {
  type LanguageConversationView,
  type SpeakingMockExam,
  type SpeakingMockFeedback,
} from "@zoonk/core/language/conversations/conversation-contract";
import { SPEAKING_MOCK_CRITERIA } from "@zoonk/core/language/conversations/speaking-mock-format";
import { LightbulbIcon } from "lucide-react";
import { useExtracted, useFormatter } from "next-intl";
import { CHIP_CLASS } from "../../_components/chip";
import { DetailsDrawer } from "../../_components/details-drawer";
import { Eyebrow } from "../../_components/eyebrow";
import {
  LabeledStepTitle,
  StepCard,
  StepDetail,
  StepHeader,
  StepTitle,
  StepTitleNumber,
} from "../../_components/step-card";
import { Steps, type StepsItem } from "../../_components/steps";
import { type LearnBuddy } from "../../buddies/use-buddy-name";
import { ResultStory } from "../../session/story/result-story";
import { type StoryBeat } from "../../session/story/story-beats";
import { TaskMainLink } from "../../shell/task-frame";
import { CallNote } from "./call-note";
import { useConversationTitle, useCriterionName } from "./conversation-labels";
import { EstimateNote, ResultRow, ResultRows } from "./result-rows";
import { TryCallAgain } from "./try-call-again";
import { type CallStartOutcome } from "./use-call-start";

const BAND_DIGITS = 1;

type Criterion = SpeakingMockFeedback["criteria"][number];

function useBandRange() {
  const format = useFormatter();

  const band = (value: number) =>
    format.number(value, {
      maximumFractionDigits: BAND_DIGITS,
      minimumFractionDigits: BAND_DIGITS,
    });

  return ({ bandHigh, bandLow }: { bandHigh: number; bandLow: number }) =>
    bandHigh === bandLow ? band(bandLow) : `${band(bandLow)}–${band(bandHigh)}`;
}

function useBandLabel() {
  const t = useExtracted();

  const labels: Record<SpeakingMockExam, string> = {
    ielts: t("Estimated band, from 0 to 9"),
    toefl: t("Estimated band, from 1 to 6"),
  };

  return (exam: SpeakingMockExam) => labels[exam];
}

function BandStep({
  conversation,
  feedback,
}: {
  conversation: LanguageConversationView;
  feedback: SpeakingMockFeedback;
}) {
  const t = useExtracted();
  const title = useConversationTitle(conversation);
  const range = useBandRange();
  const bandLabel = useBandLabel();

  return (
    <>
      <StepCard>
        <StepHeader>
          <LabeledStepTitle label={title}>
            <StepTitleNumber>{range(feedback.overall)}</StepTitleNumber>
          </LabeledStepTitle>
          <StepDetail>{bandLabel(feedback.exam)}</StepDetail>
        </StepHeader>
      </StepCard>

      <EstimateNote>{t("An estimate from one short mock, not an official score.")}</EstimateNote>
    </>
  );
}

function CriteriaStep({ feedback }: { feedback: SpeakingMockFeedback }) {
  const t = useExtracted();
  const criterionName = useCriterionName();
  const range = useBandRange();

  const rows = SPEAKING_MOCK_CRITERIA[feedback.exam].map((key) => ({
    graded: feedback.criteria.find((criterion) => criterion.criterion === key),
    key,
  }));

  const typed = rows.some((row) => !row.graded);

  return (
    <StepCard>
      <StepHeader>
        <StepTitle>{t("By criterion")}</StepTitle>
        {typed && (
          <StepDetail>
            {t("You typed your replies, so this estimate leaves out how you sound.")}
          </StepDetail>
        )}
      </StepHeader>
      <ResultRows>
        {rows.map(({ graded, key }) => (
          <ResultRow key={key}>
            <span className="flex min-w-0 items-center gap-2 font-medium">
              <span data-slot="list-row-title">{criterionName(key)}</span>
              {key === feedback.focus && <span className={CHIP_CLASS}>{t("Focus")}</span>}
            </span>
            {graded ? (
              <span className="shrink-0 font-mono font-medium whitespace-nowrap tabular-nums">
                {range(graded)}
              </span>
            ) : (
              <span className="text-muted-foreground shrink-0 text-sm">{t("Not rated")}</span>
            )}
          </ResultRow>
        ))}
      </ResultRows>
    </StepCard>
  );
}

function FocusStep({ criterion }: { criterion: Criterion }) {
  const t = useExtracted();
  const criterionName = useCriterionName();

  return (
    <>
      <StepCard>
        <StepHeader>
          <Eyebrow>{t("Work on this first")}</Eyebrow>
          <StepTitle>{criterionName(criterion.criterion)}</StepTitle>
          <StepDetail>{criterion.evidence}</StepDetail>
        </StepHeader>
      </StepCard>

      <CallNote>
        <LightbulbIcon aria-hidden="true" />
        <span>{criterion.tip}</span>
      </CallNote>
    </>
  );
}

function CriteriaDetails({ feedback }: { feedback: SpeakingMockFeedback }) {
  const t = useExtracted();
  const criterionName = useCriterionName();

  return (
    <DetailsDrawer label={t("See every criterion")} title={t("By criterion")} trigger="secondary">
      <ul className="flex flex-col gap-4">
        {feedback.criteria.map((criterion) => (
          <li className="flex flex-col gap-1 text-sm" key={criterion.criterion}>
            <p className="font-semibold">{criterionName(criterion.criterion)}</p>
            <p className="text-muted-foreground">{criterion.evidence}</p>
            <p>{criterion.tip}</p>
          </li>
        ))}
      </ul>
    </DetailsDrawer>
  );
}

function NoScoreStep() {
  const t = useExtracted();

  return (
    <StepCard>
      <StepTitle>{t("This mock has no score")}</StepTitle>
      <StepDetail>{t("Try another one when you're ready.")}</StepDetail>
    </StepCard>
  );
}

export function SpeakingMockResult({
  ask,
  buddy,
  conversation,
  earned,
  exitHref,
  feedback,
  nextHref,
  onTryAgain,
}: {
  ask: React.ReactNode;
  buddy: LearnBuddy | null | undefined;
  conversation: LanguageConversationView;
  /** What the call earned, one screen each after its result. */
  earned: readonly StoryBeat[];
  exitHref: string;
  feedback: SpeakingMockFeedback | null;
  nextHref: string;
  onTryAgain: (() => Promise<CallStartOutcome>) | null;
}) {
  const t = useExtracted();
  const focus = feedback?.criteria.find((criterion) => criterion.criterion === feedback.focus);

  const steps = feedback
    ? [
        {
          content: <BandStep conversation={conversation} feedback={feedback} />,
          id: "band",
          title: null,
        },
        feedback.criteria.length > 0 && {
          content: <CriteriaStep feedback={feedback} />,
          id: "criteria",
          title: t("By criterion"),
        },
        focus && {
          content: <FocusStep criterion={focus} />,
          id: "focus",
          title: t("Work on this first"),
        },
      ].filter((step) => step !== false && step !== undefined)
    : [{ content: <NoScoreStep />, id: "noScore", title: null }];

  const items: StepsItem[] = steps.map((step, index) => ({
    content: step.content,
    id: step.id,
    nextLabel: steps[index + 1]?.title ?? undefined,
  }));

  const wayOn = <TaskMainLink href={nextHref}>{t("Continue")}</TaskMainLink>;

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
                  hint={t("Your mock opens as soon as it's ready.")}
                  kind="speakingMock"
                  onTryAgain={onTryAgain}
                >
                  {t("Try another mock")}
                </TryCallAgain>
              )}
              {feedback && feedback.criteria.length > 0 && <CriteriaDetails feedback={feedback} />}
            </>
          }
          items={items}
          startAtEnd={page.startAtEnd}
        />
      )}
    </ResultStory>
  );
}
