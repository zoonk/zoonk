"use client";

import { useExtracted } from "next-intl";
import { TryResult } from "../../lesson/feedback/try-result";
import { ActivityTextAlternative } from "../_components/activity-canvas";
import { ActivitySoundButton, ActivitySoundNote } from "../_components/activity-sound-button";
import { ListenAction, ListenAgain } from "../_components/listen-action";
import { type useHeardNotes } from "../_utils/use-heard-notes";
import { type useInstrument } from "../_utils/use-instrument";
import { type ActivityRendererProps } from "../activity-renderer";

type HeardSoundProps = Pick<ActivityRendererProps<"keyboardFretboard">, "phase"> & {
  heard: ReturnType<typeof useHeardNotes>;
  listen: () => void;
  name: string;
  /** Its notes, said only when its name isn't them. */
  notes: string;
  preview: boolean;
};

/** What the bar does: plays the sound, then names what was heard. */
function HeardBar({ heard, listen, name, notes, phase, preview }: HeardSoundProps) {
  if (!preview) {
    return phase === "answering" && <ListenAgain onPress={listen} />;
  }

  return heard.isDone ? (
    <TryResult line={name === notes ? null : notes} onReplay={listen} tone="neutral" word={name} />
  ) : (
    <ListenAction busy={heard.isPlaying} onPress={listen} />
  );
}

/** Everything under a sound that's shown on its instrument, the same for a piano and a guitar. */
export function HeardSound({
  shown,
  status,
  ...sound
}: HeardSoundProps & {
  /** What the instrument shows, for screen readers. */
  shown: string;
  status: ReturnType<typeof useInstrument>["status"];
}) {
  const t = useExtracted();

  return (
    <>
      {sound.phase === "explore" && (
        <ActivitySoundButton onPlay={sound.listen}>{t("Play the sound")}</ActivitySoundButton>
      )}
      <ActivitySoundNote status={status} />
      <ActivityTextAlternative>{shown}</ActivityTextAlternative>
      <HeardBar {...sound} />
    </>
  );
}
