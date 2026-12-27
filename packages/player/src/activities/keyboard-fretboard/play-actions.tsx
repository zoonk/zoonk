"use client";

import { useExtracted } from "next-intl";
import { ActivityBarAction } from "../_components/activity-bar-action";
import { ListenAction, ListenAgain } from "../_components/listen-action";

/**
 * What the bar does while the learner plays: by ear, the sound comes first and then stays beside
 * the button that plays their own notes.
 */
export function PlayActions({
  asksToListen,
  canListen,
  disabled,
  isBusy,
  onListen,
  onPlay,
}: {
  /** There's nothing to find until the sound was heard. */
  asksToListen: boolean;
  canListen: boolean;
  disabled: boolean;
  isBusy: boolean;
  onListen: () => void;
  onPlay: () => void;
}) {
  const t = useExtracted();

  if (asksToListen) {
    return <ListenAction onPress={onListen} />;
  }

  return (
    <>
      {canListen && <ListenAgain onPress={onListen} />}
      <ActivityBarAction busy={isBusy} disabled={disabled} onPress={onPlay} plays>
        {t({
          description: "[instrument] Plays the notes the learner put on a piano or guitar.",
          message: "Play it",
        })}
      </ActivityBarAction>
    </>
  );
}
