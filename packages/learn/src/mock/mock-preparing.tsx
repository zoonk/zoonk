"use client";

import { GenerationTimelineStatus } from "@zoonk/ui/components/generation-timeline";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { GateWords } from "../_components/subscribe-gate";
import { getPhaseProgress } from "../generation/_utils/phase-progress";
import { FollowedRun } from "../generation/generation-follower";
import { getGenerationKind } from "../generation/generation-kinds";
import { type GenerationRun } from "../generation/generation-run";
import { useGenerationStepLabel } from "../generation/generation-step-label";
import { WaitMeter, useGenerationProgress } from "../generation/generation-wait";
import { useGenerationCopy } from "../generation/use-generation-copy";
import { useVisibleWait } from "../generation/use-visible-wait";
import { useLearnAnalytics } from "../learn-context";

/** GET /goals/{goalId}/mock-writing: the run writing the paper the learner waits for. */
export type MockWriting = {
  generationId: string | null;
  namespace: string | null;
  status: "none" | "starting" | "writing";
};

export type MockWritingWait = {
  read: () => Promise<MockWriting>;
  /** The run says the paper is written: read the screen again, which then offers Start. */
  written: () => void;
};

function MockPreparingWords({ title }: { title: string }) {
  const t = useExtracted();

  return (
    <GateWords
      line={t({
        description:
          "Shown right under a line saying the mock exam is being prepared; 'it' is the mock exam, so don't repeat the noun.",
        message: "Come back to this page to start it.",
      })}
      title={title}
    />
  );
}

export function MockWritingProgress({ run, title }: { run: GenerationRun; title?: string }) {
  const copy = useGenerationCopy("mockPaper");
  const name = title ?? copy.name;

  return (
    <div className="flex w-full min-w-0 flex-col gap-1.5" data-slot="mock-writing">
      <p className="text-sm font-medium">{name}</p>
      {Object.keys(run.steps).length > 0 && <PaperProgress name={name} run={run} />}
    </div>
  );
}

function PaperProgress({ name, run }: { name: string; run: GenerationRun }) {
  const step = useGenerationStepLabel({ kind: "mockPaper", run });
  const value = useGenerationProgress({ kind: "mockPaper", run });
  const progress = getPhaseProgress({ definition: getGenerationKind("mockPaper"), run });

  // The bar's note reads out what changes in it; the step's status says each step once instead
  // of every tick of the bar and the time left.
  return (
    <>
      <WaitMeter
        aria-live="off"
        compact
        done={progress.progress === 100}
        label={name}
        statuses={progress.phases.map((phase) => phase.status)}
        step={step}
        value={value}
        weights={progress.phases.map((phase) => phase.seconds)}
      />
      <GenerationTimelineStatus>{step}</GenerationTimelineStatus>
    </>
  );
}

function ChooserProgress({
  goalId,
  run,
  title,
}: {
  goalId: string;
  run: GenerationRun;
  title: string;
}) {
  const { track } = useLearnAnalytics();

  useVisibleWait({
    contentKind: "mockPaper",
    enabled: run.status === "following",
    goalId,
    surface: "mockChooser",
    track,
  });

  return (
    <div className="w-full min-w-0 lg:ms-auto lg:max-w-sm">
      <MockWritingProgress run={run} title={title} />
    </div>
  );
}

/**
 * A mock being prepared, over the bar where Start goes: the run writing its paper as it goes, and
 * about how long is left. With nothing writing it (what was written fell short, or the run stopped),
 * the daily preparation goes on with it, so the note says to come back.
 */
export function MockPreparingNote({
  goalId,
  title,
  wait,
}: {
  goalId: string;
  title: string;
  wait: MockWritingWait;
}) {
  const [idle, setIdle] = useState(false);

  if (idle) {
    return <MockPreparingWords title={title} />;
  }

  const readGenerationId = async () => {
    const writing = await wait.read();
    setIdle(writing.status === "none");

    return writing.generationId && writing.namespace
      ? { id: writing.generationId, namespace: writing.namespace }
      : null;
  };

  return (
    <FollowedRun
      generationId={null}
      kind="mockPaper"
      onReady={wait.written}
      readGenerationId={readGenerationId}
      restart={() => Promise.resolve(null)}
    >
      {(run) =>
        run.status === "failed" ? (
          <MockPreparingWords title={title} />
        ) : (
          <ChooserProgress goalId={goalId} run={run} title={title} />
        )
      }
    </FollowedRun>
  );
}
