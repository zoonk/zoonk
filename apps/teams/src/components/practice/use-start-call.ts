"use client";

import { useState } from "react";
import { holdMicrophone, releaseMicrophone } from "./held-call";
import { type PracticeAnswer, usePracticeAction } from "./use-practice-action";

/** Opens the microphone in the press itself, then the practice whose page takes it. */
export function useStartCall() {
  const start = usePracticeAction();
  const [isAsking, setIsAsking] = useState(false);

  const run = async (open: () => Promise<PracticeAnswer>) => {
    setIsAsking(true);
    await holdMicrophone();
    setIsAsking(false);

    start.run(async () => {
      const answer = await open().catch((): PracticeAnswer => ({ isFailed: true }));

      if (!answer || "isFailed" in answer) {
        releaseMicrophone();
      }

      return answer;
    });
  };

  return {
    isBusy: isAsking || start.isBusy,
    run: (open: () => Promise<PracticeAnswer>) => void run(open),
  };
}
