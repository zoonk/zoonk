"use client";

import {
  type CallFeedback,
  type LanguageConversationView,
} from "@zoonk/core/language/conversations/conversation-contract";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  FoldChevron,
} from "@zoonk/ui/components/collapsible";
import { isolateRightToLeft } from "@zoonk/utils/right-to-left";
import { keepSpacedMarks } from "@zoonk/utils/spaced-marks";
import { useExtracted } from "next-intl";
import { Stage, StageObject, StageTitle } from "../../_components/stage";
import { BrainPowerCount } from "../../_components/stage-readouts";
import { DoneMark } from "../../_components/status-mark";
import { StepCard, StepTitle } from "../../_components/step-card";
import { type LearnBuddy } from "../../buddies/use-buddy-name";
import { ItemLine } from "../../questions/item-text";
import { type StoryBeat } from "../../session/story/story-beats";
import { TaughtText } from "../taught-text";
import { CallResultSteps } from "./call-result-steps";
import { SpeakButton } from "./conversation-parts";
import { ResultGroup, ResultRow, ResultRows } from "./result-rows";

type Result = NonNullable<LanguageConversationView["result"]>;

type Correction = CallFeedback["corrections"][number];

function PronunciationTip({
  item,
  language,
}: {
  item: CallFeedback["pronunciation"][number];
  language: string;
}) {
  return (
    <ResultRow>
      <span className="flex min-w-0 flex-col gap-0.5">
        <span>
          <span className="font-medium" data-slot="list-row-title">
            <TaughtText language={language}>{item.word}</TaughtText>
          </span>{" "}
          <span className="text-muted-foreground font-mono text-xs">{item.respelling}</span>
        </span>
        <span className="text-muted-foreground" data-slot="list-row-description">
          <ItemLine text={item.tip} />
        </span>
      </span>
      <SpeakButton language={language} text={item.word} />
    </ResultRow>
  );
}

function BetterWay({
  improve,
  language,
}: {
  improve: Correction["occurrences"][number];
  language: string;
}) {
  const t = useExtracted();

  return (
    <div className="flex w-full flex-col gap-2 text-left">
      <ResultRows variant="panel">
        <ResultRow className="px-4">
          <span className="flex min-w-0 flex-col gap-1 wrap-anywhere">
            <span className="text-muted-foreground text-xs">
              {t({
                description:
                  "[correction-label] On-screen label for the learner’s original wording in a correction.",
                message: "You said",
              })}
            </span>
            <span>
              <TaughtText language={language}>{keepSpacedMarks(improve.said)}</TaughtText>
            </span>
          </span>
        </ResultRow>
        <ResultRow className="px-4">
          <span className="flex min-w-0 flex-col gap-1 wrap-anywhere">
            <span className="text-muted-foreground text-xs">{t("Better")}</span>
            <strong>
              <TaughtText language={language}>{keepSpacedMarks(improve.better)}</TaughtText>
            </strong>
          </span>
          <SpeakButton language={language} personal text={improve.better} />
        </ResultRow>
      </ResultRows>
    </div>
  );
}

function CorrectionRow({
  correction,
  language,
  first,
}: {
  correction: Correction;
  language: string;
  first: boolean;
}) {
  const { occurrences, why } = correction;
  const [example] = occurrences;

  if (!example) {
    return null;
  }

  return (
    <ResultRow className="py-0">
      <Collapsible defaultOpen={first} className="w-full min-w-0">
        <CollapsibleTrigger className="flex min-h-11 w-full items-center gap-3 py-2 text-left">
          <span className="flex min-w-0 flex-1 flex-col gap-0.5 wrap-anywhere in-aria-expanded:hidden">
            <span className="text-muted-foreground">
              <TaughtText language={language}>{keepSpacedMarks(example.said)}</TaughtText>
            </span>
            <span className="font-medium">
              <TaughtText language={language}>{keepSpacedMarks(example.better)}</TaughtText>
            </span>
          </span>
          <span className="hidden min-w-0 flex-1 wrap-anywhere in-aria-expanded:block">
            {isolateRightToLeft(keepSpacedMarks(why))}
          </span>
          {occurrences.length > 1 && (
            <span className="text-muted-foreground tabular-nums">{`×${occurrences.length}`}</span>
          )}
          <FoldChevron />
        </CollapsibleTrigger>
        <CollapsibleContent>
          <div className="flex flex-col gap-3 pb-4">
            {occurrences.map((occurrence, index) => (
              // oxlint-disable-next-line react/no-array-index-key -- Identical quotes can repeat in this fixed review.
              <BetterWay key={index} improve={occurrence} language={language} />
            ))}
          </div>
        </CollapsibleContent>
      </Collapsible>
    </ResultRow>
  );
}

function ReviewStep({
  feedback,
  language,
  title,
}: {
  feedback: CallFeedback;
  language: string;
  title: string;
}) {
  const t = useExtracted();
  const { corrections, pronunciation, strength } = feedback;

  return (
    <StepCard>
      <StepTitle>{title}</StepTitle>
      {corrections.length > 0 && (
        <ResultRows>
          {corrections.map((correction, index) => (
            <CorrectionRow
              correction={correction}
              first={index === 0}
              // oxlint-disable-next-line react/no-array-index-key -- This fixed review may repeat phrases and explanations.
              key={index}
              language={language}
            />
          ))}
        </ResultRows>
      )}
      {corrections.length === 0 && strength && (
        <ResultGroup id="strength" label={t("What went well")}>
          <q className="font-medium">
            <TaughtText language={language}>{keepSpacedMarks(strength)}</TaughtText>
          </q>
        </ResultGroup>
      )}
      {pronunciation.length > 0 && (
        <ResultGroup id="pronunciation" label={t("Words to practice saying")}>
          <ResultRows>
            {pronunciation.map((item) => (
              <PronunciationTip item={item} key={item.word} language={language} />
            ))}
          </ResultRows>
        </ResultGroup>
      )}
    </StepCard>
  );
}

export function ConversationResult({
  ask,
  buddy,
  conversation,
  earned,
  exitHref,
  nextHref,
  result,
}: {
  ask: React.ReactNode;
  buddy: LearnBuddy | null | undefined;
  conversation: LanguageConversationView;
  earned: readonly StoryBeat[];
  exitHref: string;
  nextHref: string;
  result: Result;
}) {
  const t = useExtracted();
  const feedback = result.feedback?.kind === "call" ? result.feedback : null;
  const language = conversation.targetLanguage;
  const title = t("Review");

  const review =
    feedback &&
    (feedback.corrections.length > 0 ||
      feedback.pronunciation.length > 0 ||
      Boolean(feedback.strength));

  const steps = [
    {
      content: (
        <Stage className="pb-6">
          <StageObject>
            <DoneMark className="size-20" />
          </StageObject>
          <div className="row-start-4 flex flex-col items-center gap-2">
            <StageTitle>{t("Call ended")}</StageTitle>
            <p className="text-muted-foreground">{feedback?.communication ?? conversation.title}</p>
          </div>
        </Stage>
      ),
      id: "finished",
      title: null,
    },
    review &&
      feedback && {
        content: <ReviewStep feedback={feedback} language={language} title={title} />,
        id: "review",
        title,
      },
    result.brainPower > 0 && {
      content: <EarnedStep brainPower={result.brainPower} />,
      id: "earned",
      title: null,
    },
  ].filter((item) => item !== false && item !== null);

  return (
    <CallResultSteps
      ask={ask}
      buddy={buddy}
      earned={earned}
      exitHref={exitHref}
      nextHref={nextHref}
      steps={steps}
    />
  );
}

function EarnedStep({ brainPower }: { brainPower: number }) {
  const t = useExtracted();

  return (
    <Stage>
      <StageObject>
        <span className="text-readout text-7xl lg:text-8xl">
          <BrainPowerCount points={brainPower} />
        </span>
      </StageObject>
      <StageTitle>{t("Brain Power")}</StageTitle>
    </Stage>
  );
}
