"use client";

import { getRoundPath } from "@/lib/rounds/round-paths";
import { type RoundPage } from "@zoonk/core/schools/rounds/get-round";
import { type RunningRounds as Running } from "@zoonk/core/schools/rounds/see-rounds";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { Meter, MeterFill } from "@zoonk/ui/components/meter";
import { ClipboardListIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { RunningRounds } from "../rounds/running-rounds";
import { useClassesDone } from "../rounds/use-classes-done";
import { WrongKeys } from "../rounds/wrong-keys";
import { useTestDays } from "../tests/use-test-days";
import { CardFrame } from "./card-frame";

/** A town office's day while its schools take a test: how far they are with the one that ends first, then the others. */
export function TownTests({
  pages,
  rounds: { running, today },
}: {
  pages: readonly RoundPage[];
  rounds: Running;
}) {
  const t = useExtracted();
  const showDays = useTestDays();
  const sayDone = useClassesDone();
  const [first, ...others] = running;
  const progress = pages.find(({ round }) => round.id === first?.id)?.progress;

  return (
    first && (
      <div className="flex flex-col gap-6">
        <CardFrame>
          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
            <p className="text-muted-foreground mb-1.5 flex items-center gap-2.5 text-sm">
              <ClipboardListIcon aria-hidden="true" className="text-foreground size-5" />
              {showDays({ day: first.lastDay, opensOn: first.firstDay, today })}
            </p>
            <h2 className="text-2xl font-semibold tracking-tight text-balance wrap-anywhere">
              {first.title}
            </h2>
            {progress && (
              <>
                <p className="text-muted-foreground text-base">{sayDone(progress)}</p>
                <Meter className="mt-3 max-w-md">
                  <MeterFill
                    className="bg-success"
                    share={progress.of > 0 ? progress.done / progress.of : 0}
                  />
                </Meter>
              </>
            )}
          </div>
          <EnterLink
            aria-label={`${t({ description: "[open-action] Opens what waits for someone.", message: "Open" })}: ${first.title}`}
            className="shrink-0"
            href={getRoundPath(first.id)}
            size="lg"
          >
            {t({ description: "[open-action] Opens what waits for someone.", message: "Open" })}
          </EnterLink>
        </CardFrame>
        {pages.map((page) => (
          <WrongKeys key={page.round.id} page={page} />
        ))}
        <RunningRounds rounds={{ running: others, today }} />
      </div>
    )
  );
}
