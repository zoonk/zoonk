"use client";

import { type GoalStop } from "@zoonk/core/stops/goal-next-contract";
import { buttonVariants } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { CoverShelf } from "../_components/cover";
import { CoverFrame } from "../_components/cover-frame";
import { EnterButton, EnterLink } from "../_components/enter-button";
import { ChangeSaveError } from "../_components/save-error";
import { StageLesson, StageLessons } from "../_components/stage-lessons";
import { useStopTitle } from "../_components/stop-copy";
import { LearnLink } from "../learn-link";
import { getStopKind } from "../session/set-stops";
import {
  type NextLevel,
  useNextLevelChip,
  useNextLevelTitle,
} from "../session/story/story-next-level";
import { useSessionAction } from "../session/use-session-action";
import { RelatedCourses } from "../stages/related-courses";
import { usePathStageName } from "../stages/stage-name";
import { useHome } from "./home-context";
import { NextCover } from "./home-cover";

function NextLevelCover({ offer }: { offer: NextLevel }) {
  const t = useExtracted();
  const { actions } = useHome();
  const title = useNextLevelTitle();
  const nextLevel = useNextLevelChip();

  const { failed, isPending, run } = useSessionAction({
    action: () => actions.acceptNextLevel(offer),
  });

  return (
    <CoverFrame
      line={t({
        description:
          "Under the name of a plan's next level, which a learner who just finished the plan can go on to.",
        message: "Starts where you finished.",
      })}
      note={failed && <ChangeSaveError />}
      subject={{ kind: "goalEnd" }}
      // The heading over it already names the goal.
      title={offer.kind === "level" ? nextLevel : title(offer)}
    >
      <EnterButton busy={isPending} onClick={run} size="lg">
        {t({
          description: "Button that starts the next level of a plan the learner just finished.",
          message: "Keep going",
        })}
      </EnterButton>
    </CoverFrame>
  );
}

/** The fights still to win, each by the stage it follows. */
function FightRows({ fights }: { fights: readonly GoalStop[] }) {
  const { actions } = useHome();
  const title = useStopTitle();
  const stageName = usePathStageName();

  return (
    fights.length > 0 && (
      <StageLessons count={fights.length}>
        {fights.map((stop) => (
          <StageLesson
            detail={stop.stage ? stageName(stop.stage) : undefined}
            key={stop.key}
            kind={getStopKind(stop)}
            open={actions.open(stop)}
            picture={null}
            title={title(stop)}
          />
        ))}
      </StageLessons>
    )
  );
}

/** What a finished goal has left without a next level: its fights, then another goal. */
function NothingNext({ fights }: { fights: readonly GoalStop[] }) {
  const t = useExtracted();
  const { newGoalHref } = useHome().actions;
  const [fight, ...others] = fights;

  if (!fight) {
    return (
      <CoverShelf>
        <CoverFrame subject={{ kind: "goalEnd" }} title={t("You finished your plan.")}>
          <EnterLink href={newGoalHref} size="lg">
            {t("New goal")}
          </EnterLink>
        </CoverFrame>
      </CoverShelf>
    );
  }

  return (
    <>
      <CoverShelf>
        <NextCover key={fight.key} stop={fight} />
        <FightRows fights={others} />
      </CoverShelf>
      <LearnLink
        className={buttonVariants({ className: "self-start", size: "lg", variant: "outline" })}
        href={newGoalHref}
      >
        {t("New goal")}
      </LearnLink>
    </>
  );
}

/** A finished goal: its next level with the fights still to win, or what's left to do in it. */
export function HomeFinished() {
  const { actions, learn } = useHome();
  const offer = learn.finished?.offer ?? null;

  // A fight that was lost or put off is as free to start as a new one.
  const fights = (learn.finished?.fights ?? []).map((stop): GoalStop => ({
    ...stop,
    status: stop.status === "active" ? "active" : "todo",
  }));

  return (
    <>
      {offer && offer.kind !== "related" ? (
        <CoverShelf>
          <NextLevelCover offer={offer} />
          <FightRows fights={fights} />
        </CoverShelf>
      ) : (
        <NothingNext fights={fights} />
      )}
      <RelatedCourses courseHref={actions.courseHref} offer={offer} />
    </>
  );
}
