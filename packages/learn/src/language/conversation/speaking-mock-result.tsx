"use client";

import {
  type LanguageConversationView,
  type SpeakingMockFeedback,
} from "@zoonk/core/language/conversations/conversation-contract";
import {
  SPEAKING_MOCK_CRITERIA,
  SPEAKING_MOCK_SCALES,
} from "@zoonk/core/language/conversations/speaking-mock-format";
import { LightbulbIcon } from "lucide-react";
import { useExtracted, useFormatter } from "next-intl";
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
import { BandScale } from "../../mock/band-scale";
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
  const { minBand, maxBand } = SPEAKING_MOCK_SCALES[feedback.exam];

  return (
    <>
      <StepCard>
        <StepHeader className="w-full gap-4">
          <LabeledStepTitle label={title}>
            <StepTitleNumber>{range(feedback.overall)}</StepTitleNumber>
          </LabeledStepTitle>
          <span className="sr-only">
            {feedback.exam === "ielts"
              ? t("Estimated band, from 0 to 9")
              : t("Estimated band, from 1 to 6")}
          </span>
          <BandScale
            className="w-full"
            low={feedback.overall.bandLow}
            high={feedback.overall.bandHigh}
            min={minBand}
            max={maxBand}
            size="page"
          />
        </StepHeader>
      </StepCard>

      <EstimateNote>{t("An estimate from one short mock, not an official score.")}</EstimateNote>
    </>
  );
}

function CriteriaStep({ feedback, typed }: { feedback: SpeakingMockFeedback; typed: boolean }) {
  const t = useExtracted();
  const criterionName = useCriterionName();
  const range = useBandRange();

  const rows = SPEAKING_MOCK_CRITERIA[feedback.exam].map((key) => ({
    graded: feedback.criteria.find((criterion) => criterion.criterion === key),
    key,
  }));

  return (
    <StepCard>
      <StepHeader>
        <StepTitle>{t("By criterion")}</StepTitle>
        {typed && (
          <StepDetail>
            {t("You typed all your answers, so we didn't score pronunciation.")}
          </StepDetail>
        )}
      </StepHeader>
      <ResultRows>
        {rows.map(({ graded, key }) => (
          <ResultRow key={key}>
            <span className="min-w-0 font-medium" data-slot="list-row-title">
              {criterionName(key)}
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

  const items: StepsItem[] = feedback
    ? [
        { content: <BandStep conversation={conversation} feedback={feedback} />, id: "band" },
        feedback.criteria.length > 0 && {
          content: (
            <CriteriaStep feedback={feedback} typed={conversation.result?.spokenSeconds === 0} />
          ),
          id: "criteria",
        },
        focus && { content: <FocusStep criterion={focus} />, id: "focus" },
      ].filter((step) => step !== false && step !== undefined)
    : [{ content: <NoScoreStep />, id: "noScore" }];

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
