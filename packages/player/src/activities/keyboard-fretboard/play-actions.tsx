"use client";

import { useExtracted } from "next-intl";
import { ActivityBarAction } from "../_components/activity-bar-action";
import { ListenAction, ListenAgain } from "../_components/listen-action";
import { type usePlayedSound } from "./use-played-sound";

/**
 * What the bar does while the learner plays: by ear, the sound comes first and then stays beside
 * the button that plays their own notes.
 */
export function PlayActions({
  disabled,
  play: { asksToListen, canListen, isAnswering, isSounding, listen, tryIt },
}: {
  disabled: boolean;
  play: Pick<
    ReturnType<typeof usePlayedSound>,
    "asksToListen" | "canListen" | "isAnswering" | "isSounding" | "listen" | "tryIt"
  >;
}) {
  const t = useExtracted();

  if (!isAnswering) {
    return null;
  }

  // There's nothing to find until the sound was heard.
  if (asksToListen) {
    return <ListenAction onPress={listen} />;
  }

  return (
    <>
      {canListen && <ListenAgain onPress={listen} />}
      <ActivityBarAction busy={isSounding} disabled={disabled} onPress={tryIt} plays>
        {t({
          description: "[instrument] Plays the notes the learner put on a piano or guitar.",
          message: "Play it",
        })}
      </ActivityBarAction>
    </>
  );
}
