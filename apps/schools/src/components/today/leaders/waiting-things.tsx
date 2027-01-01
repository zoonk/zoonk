"use client";

import { WaitingList } from "../../look/waiting-cards";
import { MySteps } from "../my-steps";
import { useNow } from "../use-now";
import { type LeaderFacts, useAllThings } from "./leader-day";

/** All that waits for whoever runs a school, and what the weekly talk left with them, which is ticked right here. */
export function LeaderWaiting({
  asOf,
  ...facts
}: Omit<LeaderFacts, "away" | "day"> & { asOf: string }) {
  const now = useNow(asOf);
  const { own, quiet } = useAllThings({ ...facts, now, steps: [] });

  return (
    <>
      {own.length + quiet.length > 0 && <WaitingList things={[...own, ...quiet]} />}
      <div className="scroll-mt-20 empty:hidden" id="steps">
        <MySteps steps={facts.steps} />
      </div>
    </>
  );
}
