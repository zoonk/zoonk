"use client";

import { type Road as RoadView } from "@zoonk/core/plans/stage-contract";
import { buttonVariants } from "@zoonk/ui/components/button";
import { ChevronLeftIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { CoverShelf } from "../_components/cover";
import { LearnLink } from "../learn-link";
import { usePageNames } from "../shell/use-page-names";
import { type HomePickedStage, useHome } from "./home-context";
import { StageHeading, StageRows, StageRowsSkeleton } from "./home-stage";

/** Without a number once the goal is finished, since the learner is in no stage. */
function BackToStage({ number, onReturn }: { number?: number; onReturn: () => void }) {
  const t = useExtracted();
  const pages = usePageNames();
  const { actions } = useHome();

  return (
    <LearnLink
      className={buttonVariants({ className: "mt-2 self-start", size: "lg", variant: "outline" })}
      href={actions.stageHref(null)}
      onNavigate={(event) => {
        event.preventDefault();
        onReturn();
        actions.openStage(null);
      }}
      prefetch={false}
    >
      <ChevronLeftIcon aria-hidden="true" data-icon="inline-start" />
      {number
        ? t({
            description:
              "On another stage of the learner's plan: goes back to the stage they're in, by its number.",
            message: "Back to Stage {number, number}",
            values: { number },
          })
        : t("Back to {page}", { page: pages.learn })}
    </LearnLink>
  );
}

/** Another stage: its lessons, each one free to start, and the way back to the learner's own. */
export function PickedStageView({
  onReturn,
  picked: { id, view },
  road,
}: {
  onReturn: () => void;
  picked: HomePickedStage;
  road: RoadView;
}) {
  const title = view?.stage.title ?? road.stages.find((stage) => stage.id === id)?.title ?? "";

  return (
    <>
      <StageHeading
        askedOften={view?.stage.askedOften}
        hasStages
        subject={view?.stage.subject}
        title={title}
      />
      <CoverShelf>{view ? <StageRows stage={view.stage} /> : <StageRowsSkeleton />}</CoverShelf>
      <BackToStage number={road.current?.number} onReturn={onReturn} />
    </>
  );
}
