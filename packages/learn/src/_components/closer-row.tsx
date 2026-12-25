"use client";

import { TricksterFace } from "@zoonk/ui/components/trickster-face";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { KindIcon } from "./kind-tile";
import { ListRowBody, ListRowContent, ListRowLeading, ListRowTitle } from "./list-group";
import { DoneMark, SkippedMark } from "./status-mark";
import { useStopTitle } from "./stop-copy";

/** What closes a run of lessons on the plan's path: a practice, a unit's call or the Trickster. */
export type PathCloserMark = {
  kind: "call" | "practice" | "trickster";
  state: "done" | "skipped" | "todo";
};

export function CloserMark({ kind, state }: PathCloserMark) {
  if (state === "done") {
    return <DoneMark />;
  }

  if (state === "skipped") {
    return <SkippedMark />;
  }

  if (kind === "trickster") {
    return <TricksterFace className="size-4" />;
  }

  return <KindIcon kind={kind === "call" ? "conversation" : "practice"} />;
}

export function useCloserState() {
  const t = useExtracted();

  return (state: PathCloserMark["state"]): string => {
    if (state === "done") {
      return t(", done");
    }

    return state === "skipped"
      ? t({
          description:
            "[block-status] Read aloud after a study block's title: the learner passed it over.",
          message: ", skipped",
        })
      : "";
  };
}

/** A fight the learner lost or put off is still theirs to win, so it reads as one not yet tried. */
function getShownState({ kind, state }: PathCloserMark): PathCloserMark["state"] {
  return kind === "trickster" && state === "skipped" ? "todo" : state;
}

/** A closer's row on a list of the path: its kind's mark, or a check once it's over, and its name. */
export function CloserRowContent(closer: PathCloserMark) {
  const { kind } = closer;
  const state = getShownState(closer);
  const stopTitle = useStopTitle();
  const stateText = useCloserState()(state);

  return (
    <>
      <ListRowLeading>
        <CloserMark kind={kind} state={state} />
      </ListRowLeading>
      <ListRowBody>
        <ListRowContent>
          <ListRowTitle className={cn(state === "done" && "text-muted-foreground")}>
            {stopTitle({ kind, number: null, title: null })}
            {stateText && <span className="sr-only">{stateText}</span>}
          </ListRowTitle>
        </ListRowContent>
      </ListRowBody>
    </>
  );
}
