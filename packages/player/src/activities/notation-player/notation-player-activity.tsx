"use client";

import { useSentenceSpace } from "@zoonk/learn/_utils/locale";
import { Button } from "@zoonk/ui/components/button";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { ActivityBarAction } from "../_components/activity-bar-action";
import { ActivityCanvas, ActivityTextAlternative } from "../_components/activity-canvas";
import { ActivitySoundButton, ActivitySoundNote } from "../_components/activity-sound-button";
import { ListenAgain } from "../_components/listen-action";
import { ShownResult } from "../_components/shown-result";
import { useNoteNames } from "../_utils/use-music-labels";
import { type ActivityRendererProps } from "../activity-renderer";
import { notationEngine } from "./notation-engine";
import { notationHeader } from "./notation-text";
import { useAbcNotation } from "./use-abc-notation";
import { useNotationPlayback } from "./use-notation-playback";

function reload() {
  void notationEngine.load();
}

/**
 * A tune written down, its notes lit as they sound. The learner hears it through once (`preview`)
 * and then answers with it in front of them, hearing it again from the bar.
 */
export function NotationPlayerActivity({
  content,
  labelId,
  phase,
  preview = false,
  shown,
}: ActivityRendererProps<"notationPlayer">) {
  const t = useExtracted();
  const { spoken } = useNoteNames();
  const space = useSentenceSpace();
  const { fields } = content;
  const { composer, title: written } = notationHeader(fields.notation);
  const title = written ?? t("Melody");
  const [hasPlayed, setHasPlayed] = useState(false);

  const { abcjs, canvasRef, containerRef, failed, outline, tune } = useAbcNotation({
    label: title,
    notation: fields.notation,
    view: fields.view,
  });

  const playback = useNotationPlayback({ abcjs, bpm: fields.tempo, tune });
  const isHeard = (hasPlayed || Boolean(shown?.isDone)) && !playback.isPlaying;

  function listen() {
    setHasPlayed(true);
    playback.play();
  }

  return (
    <ActivityCanvas className="gap-3" labelId={labelId} ref={canvasRef}>
      {!preview && (
        <p className="text-muted-foreground text-sm">
          {[title, composer].filter(Boolean).join(" · ")}
        </p>
      )}

      {failed && (
        <div className="flex flex-col items-start gap-3">
          <p className="text-muted-foreground text-sm">
            {t("The music couldn’t load. Check your connection and try again.")}
          </p>
          {preview ? (
            <ActivityBarAction onPress={reload}>{t("Try again")}</ActivityBarAction>
          ) : (
            <Button onClick={reload} variant="outline">
              {t("Try again")}
            </Button>
          )}
        </div>
      )}

      <div hidden={!tune}>
        <div
          className="text-foreground [&_.notation-playing]:fill-viz-accent [&_.notation-playing]:stroke-viz-accent w-full select-none"
          ref={containerRef}
        />
      </div>

      {phase === "explore" && (
        <ActivitySoundButton
          disabled={!tune}
          onPlay={playback.isPlaying ? playback.stop : playback.play}
        >
          {playback.isPlaying ? t("Stop") : t("Play the melody")}
        </ActivitySoundButton>
      )}

      {preview && !isHeard && !failed && (
        <ActivityBarAction
          busy={playback.isPlaying}
          disabled={tune === null}
          onPress={listen}
          plays
        >
          {t({ description: "[play-sound] A button that plays a sound.", message: "Listen" })}
        </ActivityBarAction>
      )}

      {preview && isHeard && (
        <ShownResult line={composer} onReplay={playback.play} shown={shown} word={title} />
      )}

      {!preview && phase === "answering" && <ListenAgain onPress={playback.play} />}

      <ActivitySoundNote status={playback.sound} />

      <ActivityTextAlternative>
        {outline
          .map((notes, index) =>
            t("Bar {bar}: {notes}.", {
              bar: String(index + 1),
              notes: notes.map((note) => spoken(note)).join(", "),
            }),
          )
          .join(space)}
      </ActivityTextAlternative>
    </ActivityCanvas>
  );
}
