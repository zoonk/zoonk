"use client";

import { seeAnswerAction } from "@/components/today/today-actions";
import { useEffect } from "react";

/** Says they read what was said back, once it's on screen: it leaves their Today. A read can't say it. */
export function SeenAnswer({ company, shownId }: { company: string; shownId: string }) {
  useEffect(() => {
    void seeAnswerAction({ company, id: shownId, kind: "practice" });
  }, [company, shownId]);

  return null;
}
