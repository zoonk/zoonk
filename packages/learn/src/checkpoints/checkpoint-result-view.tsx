"use client";

import { type StudyBlockCompletionView } from "@zoonk/core/sessions/completion-contract";
import { useExtracted } from "next-intl";
import { Steps } from "../_components/steps";
import { useLearnAnalytics } from "../learn-context";
import { ResultStory } from "../session/story/result-story";
import { SessionStory } from "../session/story/session-story";
import { Story } from "../session/story/story";
import { type StoryBeat, getBlockStoryBeats } from "../session/story/story-beats";
import { TaskMainLink } from "../shell/task-frame";
import { useCheckpointScreen } from "./checkpoint-context";
import { NoVerdictStep } from "./checkpoint-empty";
import { getDuelResultBeats } from "./checkpoint-result";
import { CheckpointReviewMenu } from "./checkpoint-review";
import { type DuelShowdownFacts } from "./duel-showdown";
import {
  useCheckpointOutcome,
  useEarnedBrainPower,
  useIsWon,
  useRematch,
} from "./use-checkpoint-outcome";

function ContinueLink() {
  const t = useExtracted();
  const { hrefs } = useCheckpointScreen();

  return <TaskMainLink href={hrefs.continue}>{t("Continue")}</TaskMainLink>;
}

/** The page says what Done would, so what the questions earned starts after it. */
function getEarned(completion: StudyBlockCompletionView): StoryBeat[] {
  return getBlockStoryBeats({ result: completion, taskKind: "checkpoint" }).filter(
    (beat) => beat.kind !== "done",
  );
}

/** Every question was removed before the first answer, so the fight ends with no verdict. */
function NoVerdict() {
  const { buddy, duel, hrefs } = useCheckpointScreen();
  const { completion } = duel.state;
  const wayOn = <ContinueLink />;

  return (
    <ResultStory
      buddy={buddy}
      earned={completion ? getEarned(completion) : []}
      exitHref={hrefs.exit}
      moment={completion ?? undefined}
      openingSound={completion !== null}
      wayOn={wayOn}
    >
      {(page) => (
        <Steps
          after={page.after}
          exitHref={hrefs.exit}
          finalAction={page.next ?? wayOn}
          items={[{ content: <NoVerdictStep />, id: "outcome" }]}
          kept={page.kept}
          startAtEnd={page.startAtEnd}
        />
      )}
    </ResultStory>
  );
}

function useShowdownFacts(): DuelShowdownFacts | null {
  const { checkpoint } = useCheckpointScreen();
  const outcome = useCheckpointOutcome();
  const won = useIsWon();
  const brainPower = useEarnedBrainPower();
  const rematch = useRematch();

  return (
    outcome && {
      answered: outcome.total,
      badge: won && checkpoint.reward.badge,
      brainPower,
      correct: outcome.correct,
      outcome: won ? "won" : "lost",
      passMark: checkpoint.passMark,
      rematch: won ? null : rematch,
      wins: checkpoint.result?.wins,
    }
  );
}

function renderReview(beat: StoryBeat) {
  return beat.kind === "duelOutcome" || beat.kind === "done" ? <CheckpointReviewMenu /> : null;
}

function DuelResult({ facts }: { facts: DuelShowdownFacts }) {
  const { buddy, checkpoint, duel, hrefs } = useCheckpointScreen();
  const { track } = useLearnAnalytics();
  const { completion } = duel.state;
  const rematch = facts.rematch;
  const beats = getDuelResultBeats({ blockId: checkpoint.blockId, completion, facts });

  if (!completion) {
    return (
      <Story
        beats={beats}
        exitHref={hrefs.exit}
        facts={{ buddy: buddy ?? null, rematch, testedOut: false }}
        lastActions={<ContinueLink />}
        live={false}
        menu={renderReview}
        track={track}
      />
    );
  }

  return (
    <SessionStory
      beats={beats}
      buddy={buddy ?? null}
      exitHref={hrefs.exit}
      lastActions={<ContinueLink />}
      moment={completion}
      rematch={rematch}
      menu={renderReview}
    />
  );
}

export function CheckpointResultView() {
  const facts = useShowdownFacts();
  return facts ? <DuelResult facts={facts} /> : <NoVerdict />;
}
