"use client";

import { useSentenceSpace } from "@zoonk/learn/_utils/locale";
import { Button } from "@zoonk/ui/components/button";
import { Play, Square } from "lucide-react";
import { useExtracted } from "next-intl";
import { z } from "zod";
import { ActivityCanvas, ActivityTextAlternative } from "../_components/activity-canvas";
import { ActivitySoundNote } from "../_components/activity-sound-button";
import { keepArrowKeys } from "../_utils/keep-arrow-keys";
import { pitchClassName } from "../_utils/music-notes";
import { useNoteNames } from "../_utils/use-music-labels";
import { usePracticeState } from "../_utils/use-practice-state";
import { type ActivityRendererProps } from "../activity-renderer";
import { TempoSelect, ViewToggle } from "./notation-options";
import { notationHeader, practiceTempos } from "./notation-text";
import { type NotationView, useAbcNotation } from "./use-abc-notation";
import { useNotationPlayback } from "./use-notation-playback";

const viewSchema = z.enum(["staff", "tab"]);
const tempoSchema = z.number();

type NotationPlayerProps = ActivityRendererProps<"notationPlayer">;

const PERCENT = 100;

export function NotationPlayerActivity({ content, labelId }: NotationPlayerProps) {
  const t = useExtracted();
  const { spoken } = useNoteNames();
  const space = useSentenceSpace();
  const { fields } = content;
  const header = notationHeader(fields.notation);
  const [view, setView] = usePracticeState<NotationView>("view", viewSchema, fields.view);
  const [tempo, setTempo] = usePracticeState("tempo", tempoSchema, fields.tempo);
  const title = header.title ?? t("Melody");

  const { abcjs, canvasRef, containerRef, failed, outline, tune } = useAbcNotation({
    label: title,
    notation: fields.notation,
    view,
  });

  const playback = useNotationPlayback({ abcjs, bpm: tempo, tune });
  const bars = outline.length;
  const progress = playback.bar && bars > 0 ? (playback.bar / bars) * PERCENT : 0;

  function changeView(next: NotationView) {
    playback.stop();
    setView(next);
  }

  function changeTempo(next: number) {
    playback.stop();
    setTempo(next);
  }

  return (
    <ActivityCanvas className="gap-4" labelId={labelId} ref={canvasRef}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col">
          <p className="text-base leading-tight font-semibold">{title}</p>
          {header.composer && <p className="text-muted-foreground text-sm">{header.composer}</p>}
        </div>

        <ViewToggle onChange={changeView} view={view} />
      </div>

      {failed && (
        <p className="text-muted-foreground text-sm">
          {t("The music couldn’t load. Check your connection and try again.")}
        </p>
      )}

      <div hidden={!tune}>
        <div
          className="text-foreground [&_.notation-playing]:fill-viz-accent [&_.notation-playing]:stroke-viz-accent w-full select-none"
          ref={containerRef}
        />
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Button
          aria-label={playback.isPlaying ? t("Stop") : t("Play the melody")}
          className="keep-touch-size"
          disabled={!tune}
          onClick={playback.isPlaying ? playback.stop : playback.play}
          onKeyDown={keepArrowKeys}
          size="icon-lg"
          type="button"
          variant="outline"
        >
          {playback.isPlaying ? (
            <Square aria-hidden="true" className="size-4 fill-current" />
          ) : (
            <Play aria-hidden="true" className="size-5 translate-x-px fill-current" />
          )}
        </Button>

        <div className="flex min-w-16 flex-1 flex-col gap-1.5">
          <div aria-hidden="true" className="bg-surface-3 h-1.5 overflow-hidden rounded-full">
            <div
              className="bg-viz-secondary h-full rounded-full motion-safe:transition-[width]"
              style={{ width: `${progress}%` }}
            />
          </div>
          <p aria-live="polite" className="text-muted-foreground text-xs tabular-nums">
            {playback.bar
              ? t("Bar {bar} of {bars}", { bar: String(playback.bar), bars: String(bars) })
              : t("{bars, plural, one {# bar} other {# bars}}", { bars })}
          </p>
        </div>

        <TempoSelect onChange={changeTempo} tempo={tempo} tempos={practiceTempos(fields.tempo)} />
      </div>

      <ActivitySoundNote status={playback.sound} />

      <ActivityTextAlternative>
        {outline
          .map((notes, index) =>
            t("Bar {bar}: {notes}.", {
              bar: String(index + 1),
              notes: notes.map((midi) => spoken(pitchClassName(midi))).join(", "),
            }),
          )
          .join(space)}
      </ActivityTextAlternative>
    </ActivityCanvas>
  );
}
