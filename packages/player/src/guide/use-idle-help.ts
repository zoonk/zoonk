import { type PracticeGuide } from "@zoonk/core/library/activities/guide/guide-contract";
import { useEffect, useState } from "react";

type IdleHelp = "none" | "nudge" | "show";

/** A learner who stops sees what's live move once, then the app offers to do the turn. */
export function useIdleHelp({
  help,
  isWaiting,
  since,
}: {
  help: PracticeGuide["help"];
  /** The turn waits for the learner. */
  isWaiting: boolean;
  /** Changes with whatever the learner does, which starts the wait again. */
  since: string;
}): IdleHelp {
  const [idle, setIdle] = useState<{ help: IdleHelp; since: string }>({ help: "none", since });

  useEffect(() => {
    if (!isWaiting) {
      return;
    }

    const nudge = setTimeout(() => setIdle({ help: "nudge", since }), help.nudgeAfterMs);
    const show = setTimeout(() => setIdle({ help: "show", since }), help.showAfterMs);

    return () => {
      clearTimeout(nudge);
      clearTimeout(show);
    };
  }, [help, isWaiting, since]);

  return isWaiting && idle.since === since ? idle.help : "none";
}
