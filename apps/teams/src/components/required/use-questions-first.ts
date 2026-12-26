"use client";

import { useState } from "react";
import { type AskedParts, useAskParts } from "./use-ask-parts";

const NO_QUESTIONS: AskedParts = {
  part: {
    answerer: null,
    otherAnswerer: null,
    policy: null,
    words: {},
    worksAt: { city: null, country: "", region: null, work: [] },
  },
  rows: [],
  trainingId: "",
};

/**
 * What a law's course still needs from the company, asked before what comes after a press. It lives in the sheet that gives
 * it, which is kept while the page under it changes.
 */
export function useQuestionsFirst(company: string, asked: AskedParts = NO_QUESTIONS) {
  const { ask, left, sheet } = useAskParts({ company, ...asked });
  // Once each was answered or left for later, what's left to press is who gets it.
  const [isFilled, setIsFilled] = useState(false);
  const isAsking = left > 0 && !isFilled;

  const askFirst = (goOn?: () => void) => {
    if (!isAsking) {
      goOn?.();
      return;
    }

    ask(() => {
      setIsFilled(true);
      goOn?.();
    });
  };

  return { askFirst, left: isAsking ? left : 0, question: sheet };
}
