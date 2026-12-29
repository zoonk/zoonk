"use client";

import { type DrawnExplanationOf } from "@zoonk/core/library/drawings/drawn-contract";
import { useId, useState } from "react";
import { ActivityBarAction } from "../../activities/_components/activity-bar-action";
import { startActivityAudio } from "../../activities/_utils/activity-audio";
import { getEndPicture } from "../../drawings/_utils/painted-shapes";
import { DrawingBoard } from "../../drawings/drawing-board";
import { isDrawnDone } from "../_utils/drawn-steps";
import { useBoardBeat, useIsOnBoard } from "../board-beat";
import { BoardResult } from "../feedback/board-result";
import { TryResult } from "../feedback/try-result";
import { useLessonPlayer, useLessonPlayerConfig } from "../lesson-player-context";
import { type StepOf } from "../steps/lesson-step-view-props";
import { DrawnPicture } from "./drawn-figure";
import { getPlace, movePicture, playWatch } from "./drawn-frames";
import { DrawnTelling } from "./drawn-telling";
import { useLessonDrawing } from "./use-lesson-drawing";

/** They read what's about to happen, press, and watch. The words about it come only once it's over. */
export function DrawnWatch({
  drawn,
  step,
}: {
  drawn: DrawnExplanationOf<"watch">;
  step: StepOf<"explanation">;
}) {
  const labelId = useId();
  const isOnBoard = useIsOnBoard();
  const drawing = useLessonDrawing();
  const { soundsEnabled } = useLessonPlayerConfig();
  const { actions, state } = useLessonPlayer();
  const [plays, setPlays] = useState({ finished: 0, started: 0 });

  const { after, afterMarks, marks, place, press, start, text, word } = drawn;
  const isDone = isDrawnDone(state, step.id);
  const isPlaying = plays.started !== plays.finished;
  const isEnded = isDone && !isPlaying;
  const startPicture = getPlace(drawing, start).picture;
  const rest = isDone ? getEndPicture(drawing, place) : startPicture;

  const play = () => {
    if (!isPlaying) {
      void startActivityAudio();
      setPlays({ ...plays, started: plays.started + 1 });
    }
  };

  useBoardBeat(play);

  const settle = () => {
    setPlays({ ...plays, finished: plays.started });
    actions.finishDrawnPlay(step.id);
  };

  return (
    <>
      <DrawnTelling labelId={labelId} marks={step.marks} text={text} title={step.content.title}>
        <DrawnPicture labelId={labelId} onClick={play}>
          <DrawingBoard
            drawing={drawing}
            hasPlayed={isEnded}
            marks={isEnded ? afterMarks : (!isPlaying && marks) || []}
            onSettled={settle}
            place={isEnded ? place : start}
            run={
              plays.started === 0
                ? { frames: [movePicture(rest)], id: "rest" }
                : {
                    frames: playWatch({
                      again: plays.started > 1 || isDone,
                      drawing,
                      place,
                      start,
                    }),
                    from: startPicture,
                    id: `play-${String(plays.started)}`,
                  }
            }
            soundsEnabled={soundsEnabled}
          />
        </DrawnPicture>
      </DrawnTelling>

      {isOnBoard && <BoardResult isShown={isEnded} line={after} word={word} />}

      {isDone && !isOnBoard && (
        <TryResult
          isReplaying={isPlaying}
          line={after}
          onReplay={play}
          tone="neutral"
          word={word}
        />
      )}

      {!isDone && (
        <ActivityBarAction plays disabled={isPlaying} onPress={play}>
          {press}
        </ActivityBarAction>
      )}
    </>
  );
}
