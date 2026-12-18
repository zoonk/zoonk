"use client";

import { type OwnedCertificateFacts } from "@zoonk/core/certificates/certificate-contract";
import { BuddyGlassesArt } from "@zoonk/ui/components/buddy-glasses-art";
import { BEAT_MS } from "@zoonk/ui/lib/motion";
import { cn } from "@zoonk/ui/lib/utils";
import { BrainIcon, CheckIcon } from "lucide-react";
import { useExtracted, useFormatter } from "next-intl";
import { lazy } from "react";
import { StageLabel, StageObject, StageTitle } from "../../_components/stage";
import { StageEnergy, StageLevel } from "../../_components/stage-objects";
import { useFormatShare } from "../../_utils/percent";
import { toBeltColor } from "../../_utils/use-belt-name";
import { BuddyArt } from "../../buddies/buddy-art";
import { type LearnBuddy, resolveLearnBuddy } from "../../buddies/use-buddy-name";
import { toBuddyGlasses, useCeremonyCopy } from "../../ceremonies/use-ceremony-copy";
import { type DuelRematch } from "../../checkpoints/duel-showdown";
import { loadDuelShowdown } from "../../checkpoints/load-duel-showdown";
import { useLearnRoutes } from "../../learn-context";
import { FinishedChapterMoment } from "../../mind-maps/finished-chapter-map";
import { type ShownReminderAsk } from "../../reminders/reminder-offer";
import { type StoryBeat } from "./story-beats";
import { StageBurst } from "./story-burst";
import { StageCertificate, useCertificateTitle } from "./story-certificate";
import { StageChapter } from "./story-chapter";
import { DoneScreen, STORY_BUDDY_CLASS } from "./story-done";
import { useStoryHost } from "./story-host";
import { MissionsBeat } from "./story-missions";
import { NextLevelScreen } from "./story-next-level";
import { OnboardingMissionScreen } from "./story-onboarding-mission";
import { SetDoneScreen } from "./story-set-done";
import { StageWonScreen } from "./story-stage-won";
import { WeekScreen } from "./story-week";

type Beat<Kind extends StoryBeat["kind"]> = Extract<StoryBeat, { kind: Kind }>;

const DuelShowdown = lazy(loadDuelShowdown);

function LevelScreen({ arrives, beat }: { arrives: boolean; beat: Beat<"level"> }) {
  const t = useExtracted();
  const format = useFormatter();

  return (
    <>
      <StageObject>
        <StageLevel
          arrives={arrives ? { delayMs: 0 } : null}
          color={beat.color}
          level={beat.level}
        />
        <StageBurst />
      </StageObject>
      <StageTitle>{t("Level {level}", { level: format.number(beat.level) })}</StageTitle>
      <StageLabel tone="brain">
        <BrainIcon aria-hidden="true" />
        {t({
          description: "Under a new level's title: the Brain Power the learner has now reached.",
          message: "{points} Brain Power",
          values: { points: format.number(beat.brainPower) },
        })}
      </StageLabel>
    </>
  );
}

const PERCENT = 100;

/** Drawn like the level beat: the object, its name, then its number under it. */
function EnergyScreen({ arrives, beat }: { arrives: boolean; beat: Beat<"energy"> }) {
  const t = useExtracted();
  const formatShare = useFormatShare();
  const percent = (value: number) => formatShare(value / PERCENT);

  return (
    <>
      <StageObject>
        <StageEnergy
          energy={beat.change?.after ?? beat.reached}
          from={arrives ? beat.change?.before : undefined}
        />
      </StageObject>
      <StageTitle>{t("Energy")}</StageTitle>
      <StageLabel>{percent(beat.change?.after ?? beat.reached)}</StageLabel>
    </>
  );
}

function MilestoneScreen({
  arrives,
  beat,
  buddy: learnerBuddy,
  worn,
}: {
  arrives: boolean;
  beat: Beat<"milestone">;
  buddy: LearnBuddy | null;
  worn?: boolean;
}) {
  const t = useExtracted();
  const buddy = resolveLearnBuddy(learnerBuddy);
  const belt = beat.milestoneKind === "belt" ? toBeltColor(beat.key) : null;
  const glasses = beat.milestoneKind === "glasses" ? toBuddyGlasses(beat.key) : null;

  const copy = useCeremonyCopy({
    buddy,
    canWear: false,
    milestone: {
      beltStartBrainPower: beat.beltStartBrainPower,
      id: beat.milestoneId,
      key: beat.key,
      kind: beat.milestoneKind,
    },
  });

  return (
    <>
      <StageObject>
        {glasses && !worn ? (
          <BuddyGlassesArt className="w-48 max-w-full" glasses={glasses} />
        ) : (
          <BuddyArt
            buddy={{
              ...buddy,
              beltColor: belt ?? buddy.beltColor,
              glasses: glasses ?? buddy.glasses,
            }}
            className={STORY_BUDDY_CLASS}
            expression="happy"
            fit="ink"
            reaction={
              arrives
                ? { act: beat.milestoneKind === "glasses" ? "proud" : "cheer", delayMs: BEAT_MS }
                : undefined
            }
          />
        )}
        {beat.milestoneKind !== "glasses" && <StageBurst />}
      </StageObject>
      <StageTitle>{copy.title}</StageTitle>
      {glasses && worn ? (
        <StageLabel data-slot="glasses-worn" tone="success">
          <CheckIcon aria-hidden="true" />
          {t({
            description:
              "Under the name of glasses the learner just earned, once they chose to put them on their buddy: the buddy wears them now. Beside a check mark.",
            message: "Wearing them",
          })}
        </StageLabel>
      ) : (
        <StageLabel>{copy.detail}</StageLabel>
      )}
    </>
  );
}

function CertificateScreen({ arrives, facts }: { arrives: boolean; facts: OwnedCertificateFacts }) {
  const title = useCertificateTitle(facts);

  return (
    <>
      <StageObject>
        <StageCertificate arrives={arrives} facts={facts} />
      </StageObject>
      <StageTitle>{title}</StageTitle>
    </>
  );
}

function ChapterScreen({
  arrives,
  beat,
  goalId,
}: {
  arrives: boolean;
  beat: Beat<"chapter">;
  goalId: string | null;
}) {
  const t = useExtracted();

  return (
    <>
      <StageObject>
        <StageChapter arrives={arrives} lessons={null} />
      </StageObject>
      <StageTitle>{t("Chapter finished")}</StageTitle>
      <div className={cn("row-start-5 mt-3 flex w-full flex-col items-center gap-4 lg:mt-4")}>
        <p className="text-muted-foreground text-base lg:text-xl">{beat.title}</p>
        {goalId && (
          <div className="w-full text-left">
            <FinishedChapterMoment
              chapter={{ chapterId: beat.chapterId, goalId, title: beat.title }}
            />
          </div>
        )}
      </div>
    </>
  );
}

function NextLevelBeat({ arrives, beat }: { arrives: boolean; beat: Beat<"nextLevel"> }) {
  const host = useStoryHost();
  const routes = useLearnRoutes();

  return (
    <NextLevelScreen
      arrives={arrives}
      courseHref={(course) => host?.courseHref?.(course) ?? routes.today}
      offer={beat.offer}
    />
  );
}

export type StoryScreenFacts = {
  buddy: LearnBuddy | null;
  goalId: string | null;
  /** Where a lost duel can be fought again. */
  rematch?: DuelRematch | null;
  testedOut: boolean;
};

/** One beat's screen: its object, its title and its one label or row of readouts, for a `Stage`. */
export function BeatScreen({
  answer,
  arrives,
  ask,
  beat,
  facts,
}: {
  /** What the learner chose on a screen with a choice, once made: the glasses worn, the reminder on. */
  answer?: boolean;
  arrives: boolean;
  /** The daily reminder the week's screen asks about; null when it doesn't. */
  ask: ShownReminderAsk | null;
  beat: StoryBeat;
  facts: StoryScreenFacts;
}) {
  switch (beat.kind) {
    case "done":
      return (
        <DoneScreen
          arrives={arrives}
          buddy={facts.buddy}
          facts={beat}
          testedOut={facts.testedOut}
        />
      );
    case "duelOutcome":
      return (
        <DuelShowdown
          arrives={arrives}
          buddy={facts.buddy}
          facts={{
            answered: beat.answered,
            badge: beat.badgeId !== null,
            brainPower: beat.brainPower,
            completes: beat.completes,
            correct: beat.correct,
            outcome: beat.outcome,
            passMark: beat.passMark,
            rematch: beat.outcome === "lost" ? (facts.rematch ?? null) : null,
            wins: beat.wins,
          }}
        />
      );
    case "level":
      return <LevelScreen arrives={arrives} beat={beat} />;
    case "energy":
      return <EnergyScreen arrives={arrives} beat={beat} />;
    case "missions":
      return <MissionsBeat arrives={arrives} beat={beat} buddy={facts.buddy} />;
    case "onboardingMission":
      return <OnboardingMissionScreen arrives={arrives} beat={beat} buddy={facts.buddy} />;
    case "milestone":
      return <MilestoneScreen arrives={arrives} beat={beat} buddy={facts.buddy} worn={answer} />;
    case "certificate":
      return <CertificateScreen arrives={arrives} facts={beat.certificate} />;
    case "chapter":
      return <ChapterScreen arrives={arrives} beat={beat} goalId={facts.goalId} />;
    case "week":
      return (
        <WeekScreen
          arrives={arrives}
          ask={answer === undefined ? ask : null}
          beat={beat}
          reminded={answer}
        />
      );
    case "block":
      return <SetDoneScreen arrives={arrives} beat={beat} goalId={facts.goalId} />;
    case "stageWon":
      return <StageWonScreen arrives={arrives} beat={beat} buddy={facts.buddy} />;
    case "nextLevel":
      return <NextLevelBeat arrives={arrives} beat={beat} />;
    default:
      return beat satisfies never;
  }
}
