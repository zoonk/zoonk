"use client";

import { useExtracted } from "next-intl";
import { ActivityTextAlternative } from "../_components/activity-canvas";
import { ActivitySoundButton, ActivitySoundNote } from "../_components/activity-sound-button";
import { ListenAction, ListenAgain } from "../_components/listen-action";
import { ShownResult } from "../_components/shown-result";
import { type useHeardNotes } from "../_utils/use-heard-notes";
import { type useInstrument } from "../_utils/use-instrument";
import { type ActivityRendererProps } from "../activity-renderer";

type HeardSoundProps = Pick<ActivityRendererProps<"keyboardFretboard">, "phase" | "shown"> & {
  heard: ReturnType<typeof useHeardNotes>;
  listen: () => void;
  name: string;
  /** Its notes, said only when its name isn't them. */
  notes: string;
  preview: boolean;
};

/** What the bar does: plays the sound, then names what was heard. */
function HeardBar({ heard, listen, name, notes, phase, preview, shown }: HeardSoundProps) {
  if (!preview) {
    return phase === "answering" && <ListenAgain onPress={listen} />;
  }

  return heard.isDone || (shown?.isDone && !heard.isPlaying) ? (
    <ShownResult line={name === notes ? null : notes} onReplay={listen} shown={shown} word={name} />
  ) : (
    <ListenAction busy={heard.isPlaying} onPress={listen} />
  );
}

/** Everything under a sound that's shown on its instrument, the same for a piano and a guitar. */
export function HeardSound({
  alternative,
  status,
  ...sound
}: HeardSoundProps & {
  /** What the instrument shows, for screen readers. */
  alternative: string;
  status: ReturnType<typeof useInstrument>["status"];
}) {
  const t = useExtracted();

  return (
    <>
      {sound.phase === "explore" && (
        <ActivitySoundButton onPlay={sound.listen}>{t("Play the sound")}</ActivitySoundButton>
      )}
      <ActivitySoundNote status={status} />
      <ActivityTextAlternative>{alternative}</ActivityTextAlternative>
      <HeardBar {...sound} />
    </>
  );
}
