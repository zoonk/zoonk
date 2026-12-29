"use client";

import { type Road as RoadView } from "@zoonk/core/plans/stage-contract";
import { buttonVariants } from "@zoonk/ui/components/button";
import { ChevronLeftIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useRef } from "react";
import { LearnLink } from "../learn-link";
import { type HomePickedStage, useHome } from "./home-context";
import { StageHeading, StageRows, StageRowsSkeleton } from "./home-stage";

/** This button goes with the stage it leaves, so the keyboard goes on from the one it goes back to. */
function focusStage(button: Element | null, id: number) {
  button
    ?.closest("[data-slot=home]")
    ?.querySelector<HTMLElement>(`[data-stage="${id}"] a`)
    ?.focus({ preventScroll: true });
}

function BackToStage({ id, number }: { id: number; number: number }) {
  const t = useExtracted();
  const { actions } = useHome();
  const link = useRef<HTMLAnchorElement>(null);

  return (
    <LearnLink
      className={buttonVariants({ className: "mt-2 self-center", size: "lg", variant: "outline" })}
      href={actions.stageHref(null)}
      onNavigate={(event) => {
        event.preventDefault();
        focusStage(link.current, id);
        actions.openStage(null);
      }}
      prefetch={false}
      ref={link}
    >
      <ChevronLeftIcon aria-hidden="true" data-icon="inline-start" />
      {t({
        description:
          "On another stage of the learner's plan: goes back to the stage they're in, by its number.",
        message: "Back to Stage {number, number}",
        values: { number },
      })}
    </LearnLink>
  );
}

/** Another stage: its lessons, each one free to start, and the way back to the learner's own. */
export function PickedStageView({
  picked: { id, view },
  road,
}: {
  picked: HomePickedStage;
  road: RoadView;
}) {
  const title = view?.stage.title ?? road.stages.find((stage) => stage.id === id)?.title ?? "";

  return (
    <>
      <StageHeading hasStages subject={view?.stage.subject} title={title} />
      {view ? <StageRows stage={view.stage} /> : <StageRowsSkeleton />}
      {road.current && <BackToStage {...road.current} />}
    </>
  );
}
