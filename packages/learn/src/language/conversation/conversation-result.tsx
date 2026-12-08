"use client";

import {
  type CallFeedback,
  type LanguageConversationView,
} from "@zoonk/core/language/conversations/conversation-contract";
import { useExtracted } from "next-intl";
import { DiffLines } from "../../_components/diff-lines";
import { StepCard, StepTitle } from "../../_components/step-card";
import { Steps, type StepsItem } from "../../_components/steps";
import { type LearnBuddy } from "../../buddies/use-buddy-name";
import { ItemLine } from "../../questions/item-text";
import { ResultStory } from "../../session/story/result-story";
import { type StoryBeat } from "../../session/story/story-beats";
import { TaskMainLink } from "../../shell/task-frame";
import { ChecklistRow, ChecklistRows } from "../checklist-rows";
import { EarnedStep, StarsStep } from "./call-stars-step";
import { SpeakButton } from "./conversation-parts";
import { ResultGroup, ResultRow, ResultRows } from "./result-rows";

type Result = NonNullable<LanguageConversationView["result"]>;

type Objective = LanguageConversationView["objectives"][number];

function WentWellStep({
  feedback,
  language,
  met,
  title,
}: {
  feedback: CallFeedback | null;
  language: string;
  met: Objective[];
  title: string;
}) {
  const t = useExtracted();
  const phrases = feedback?.wentWell ?? [];

  return (
    <StepCard>
      <StepTitle>{title}</StepTitle>

      {met.length > 0 && (
        <ChecklistRows aria-label={t("Goals of the call")}>
          {met.map((objective) => (
            <ChecklistRow done key={objective.label} lang={language}>
              {objective.label}
            </ChecklistRow>
          ))}
        </ChecklistRows>
      )}

      {phrases.length > 0 && (
        <ResultGroup id="went-well" label={t("Phrases you said well")}>
          <ResultRows>
            {phrases.map((phrase) => (
              <ResultRow className="font-medium" key={phrase}>
                <q data-slot="list-row-title" lang={language}>
                  {phrase}
                </q>
              </ResultRow>
            ))}
          </ResultRows>
        </ResultGroup>
      )}
    </StepCard>
  );
}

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
          <span className="font-medium" data-slot="list-row-title" lang={language}>
            {item.word}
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
  improve: NonNullable<CallFeedback["improve"]>;
  language: string;
}) {
  const t = useExtracted();

  return (
    <div className="flex w-full flex-col gap-2 text-left">
      <div lang={language}>
        <DiffLines
          labels={{
            added: t("Better"),
            removed: t({
              description:
                "[correction-label] On-screen label for the learner’s original wording in a correction.",
              message: "You said",
            }),
          }}
          lines={[
            { kind: "removed", text: improve.said },
            { kind: "added", text: improve.better },
          ]}
        />
      </div>
      <div className="flex items-start justify-between gap-3">
        <p className="text-muted-foreground text-compact leading-snug">{improve.why}</p>
        <SpeakButton language={language} personal text={improve.better} />
      </div>
    </div>
  );
}

function ImproveStep({
  feedback,
  language,
  missed,
  title,
}: {
  feedback: CallFeedback | null;
  language: string;
  missed: Objective[];
  title: string;
}) {
  const t = useExtracted();
  const improve = feedback?.improve ?? null;
  const pronunciation = feedback?.pronunciation ?? [];

  return (
    <StepCard>
      <StepTitle>{title}</StepTitle>

      {improve && <BetterWay improve={improve} language={language} />}

      {missed.length > 0 && (
        <ChecklistRows
          aria-label={t({
            description: "The call's goals, things to say, that the learner hasn't said yet.",
            message: "Goals still to get across",
          })}
        >
          {missed.map((objective) => (
            <ChecklistRow done={false} key={objective.label} lang={language}>
              {objective.label}
            </ChecklistRow>
          ))}
        </ChecklistRows>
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
  /** What the call earned, one screen each after its result. */
  earned: readonly StoryBeat[];
  exitHref: string;
  nextHref: string;
  result: Result;
}) {
  const t = useExtracted();
  const feedback = result.feedback?.kind === "call" ? result.feedback : null;
  const language = conversation.targetLanguage;
  const met = conversation.objectives.filter((objective) => objective.met);
  const missed = conversation.objectives.filter((objective) => !objective.met);
  const wentWell = met.length > 0 || (feedback?.wentWell.length ?? 0) > 0;

  const toImprove =
    missed.length > 0 || Boolean(feedback?.improve) || (feedback?.pronunciation.length ?? 0) > 0;

  const wentWellTitle = t("What went well");
  const improveTitle = t("To improve");

  const steps = [
    {
      content: <StarsStep conversation={conversation} result={result} />,
      id: "stars",
      title: null,
    },
    wentWell && {
      content: (
        <WentWellStep feedback={feedback} language={language} met={met} title={wentWellTitle} />
      ),
      id: "wentWell",
      title: wentWellTitle,
    },
    toImprove && {
      content: (
        <ImproveStep feedback={feedback} language={language} missed={missed} title={improveTitle} />
      ),
      id: "improve",
      title: improveTitle,
    },
    result.brainPower > 0 && {
      content: <EarnedStep brainPower={result.brainPower} />,
      id: "earned",
      title: null,
    },
  ].filter((item) => item !== false);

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
          items={items}
          startAtEnd={page.startAtEnd}
        />
      )}
    </ResultStory>
  );
}
