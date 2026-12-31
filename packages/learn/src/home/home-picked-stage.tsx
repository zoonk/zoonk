"use client";

import { type Road as RoadView } from "@zoonk/core/plans/stage-contract";
import { Button, buttonVariants } from "@zoonk/ui/components/button";
import { ChevronLeftIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { CoverShelf } from "../_components/cover";
import { ChangeSaveError } from "../_components/save-error";
import { LearnLink } from "../learn-link";
import { useSessionAction } from "../session/use-session-action";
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
      className={buttonVariants({ size: "lg", variant: "outline" })}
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

/** Its lessons are the next ones again, so it opens as the learner's own stage. */
function AddBack({ onReturn, stopKey }: { onReturn: () => void; stopKey: string }) {
  const t = useExtracted();
  const { actions } = useHome();

  const { failed, isPending, run } = useSessionAction({
    action: async () => {
      const added = await actions.addBack(stopKey);

      if (added) {
        onReturn();
        actions.openStage(null);
      }

      return added;
    },
  });

  return (
    <>
      <Button busy={isPending} onClick={run} size="lg" variant="outline">
        {t("Add back")}
      </Button>
      {failed && <ChangeSaveError className="basis-full" />}
    </>
  );
}

/**
 * Another stage: its lessons, each one free to start, and the way back to the learner's own. One that
 * left the plan as known can come back to it from here.
 */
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

  const known = view?.stage.known
    ? view.stage.stops.find(({ status }) => status === "known")
    : null;

  return (
    <>
      <StageHeading
        askedOften={view?.stage.askedOften}
        hasStages
        subject={view?.stage.subject}
        title={title}
      />
      <CoverShelf>{view ? <StageRows stage={view.stage} /> : <StageRowsSkeleton />}</CoverShelf>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <BackToStage number={road.current?.number} onReturn={onReturn} />
        {known && <AddBack onReturn={onReturn} stopKey={known.key} />}
      </div>
    </>
  );
}
