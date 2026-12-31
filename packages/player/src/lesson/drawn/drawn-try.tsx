"use client";

import { type DrawnExplanationOf } from "@zoonk/core/library/drawings/drawn-contract";
import { type LessonDrawing } from "@zoonk/core/library/drawings/lesson-drawing";
import { QuestionPages } from "@zoonk/learn/_components/question-pages";
import { playSound } from "@zoonk/ui/lib/sounds";
import { cn } from "@zoonk/ui/lib/utils";
import { useId, useState } from "react";
import { ActivityBarAction } from "../../activities/_components/activity-bar-action";
import { startActivityAudio } from "../../activities/_utils/activity-audio";
import { InteractiveStepLayout } from "../../components/step-layouts";
import { DrawingBoard } from "../../drawings/drawing-board";
import { type DrawingRun } from "../../drawings/use-drawing-run";
import { isDrawnDone } from "../_utils/drawn-steps";
import { useBoardBeat, useIsOnBoard } from "../board-beat";
import { BoardResult } from "../feedback/board-result";
import { TryResult } from "../feedback/try-result";
import { useLessonPlayer, useLessonPlayerConfig } from "../lesson-player-context";
import { type StepOf } from "../steps/lesson-step-view-props";
import { DrawnFigure, DrawnPicture } from "./drawn-figure";
import { getPlace, movePicture, playPlace, slowDown } from "./drawn-frames";
import { DrawnTask } from "./drawn-task";
import {
  type Attempt,
  type AttemptAction,
  getTryAnswer,
  getTryMoves,
  reduceAttempt,
} from "./drawn-try-state";
import { useLessonDrawing } from "./use-lesson-drawing";

function toRun({ place, run, stage }: Attempt, drawing: LessonDrawing): DrawingRun {
  const at = getPlace(drawing, place);
  const id = String(run);

  if (stage === "open") {
    return { frames: [movePicture(at.picture)], id };
  }

  const film = playPlace(at);
  return { frames: stage === "replaying" ? slowDown(film) : film, from: at.picture, id };
}

export function DrawnTry({
  drawn,
  step,
}: {
  drawn: DrawnExplanationOf<"try">;
  step: StepOf<"explanation">;
}) {
  const labelId = useId();
  const drawing = useLessonDrawing();
  const { soundsEnabled } = useLessonPlayerConfig();
  const { actions, state } = useLessonPlayer();
  const isDone = isDrawnDone(state, step.id);
  const isOnBoard = useIsOnBoard();

  const [made, setMade] = useState<Attempt | null>(null);
  const [isTouched, setIsTouched] = useState(false);

  const opening: Attempt = isDone
    ? { place: drawn.works.places[0] ?? drawn.start, run: 0, stage: "answered" }
    : { place: drawn.start, run: 0, stage: "open" };

  const attempt = made ?? opening;

  const act = (action: AttemptAction) => setMade((last) => reduceAttempt(last ?? opening, action));

  const { ask, press, text } = drawn;
  const { place, stage } = attempt;
  const { film, moves, picture } = getPlace(drawing, place);
  const answer = getTryAnswer(drawn, place);
  const isSaid = stage === "answered" || stage === "replaying";
  const isFilmOn = stage === "running" || stage === "replaying";
  const canMove = !isDone && !isFilmOn;

  const settle = () => {
    act({ type: "settled" });

    if (stage === "running" && answer?.tone === "almost") {
      actions.missDrawnTry(step.id);
    }

    if (stage === "running" && answer?.isDone) {
      actions.finishDrawnPlay(step.id);

      if (answer.tone === "right") {
        playSound("right", { silent: !soundsEnabled });
      }
    }
  };

  const tryIt = () => {
    void startActivityAudio();
    act({ type: "pressed" });
  };

  // A class says out loud what it would do, and then sees the way that works.
  useBoardBeat(() => {
    act({ place: drawn.works.places[0] ?? drawn.start, type: "moved" });
    tryIt();
  });

  const replay = () => {
    void startActivityAudio();
    act({ type: "replayed" });
  };

  const allowed = canMove ? getTryMoves(drawn, moves) : [];
  const onlyPress = getTryMoves(drawn, getPlace(drawing, drawn.start).moves).length === 0;
  const Figure = onlyPress ? DrawnPicture : DrawnFigure;

  const pressDrawing = () => {
    if (!isFilmOn) {
      (isDone ? replay : tryIt)();
    }
  };

  return (
    <>
      <InteractiveStepLayout className="gap-5 [@media(41rem<=height<46rem)]:gap-4 [@media(height<41rem)]:gap-3">
        <QuestionPages fillsPage support={<DrawnTask ask={ask} id={labelId} text={text} />}>
          <Figure
            className={cn("order-first", !onlyPress && "[@media(41rem<=height<46rem)]:py-3")}
            labelId={labelId}
            onClick={onlyPress ? pressDrawing : undefined}
            onPointerDown={() => setIsTouched(true)}
          >
            <DrawingBoard
              drawing={drawing}
              hasPlayed={isSaid}
              hints={!isSaid && !isFilmOn}
              isTouched={!onlyPress}
              moves={allowed}
              onMove={(to) => act({ place: to, type: "moved" })}
              onSettled={settle}
              place={place}
              run={toRun(attempt, drawing)}
              showsHand={!made && !isTouched && !isOnBoard}
              soundsEnabled={soundsEnabled}
            />
          </Figure>
        </QuestionPages>
      </InteractiveStepLayout>

      {isOnBoard ? (
        <BoardResult {...drawn.works} isShown={stage === "answered"} />
      ) : (
        <>
          {isSaid && answer && (
            <TryResult
              isReplaying={stage === "replaying"}
              line={answer.line}
              onReplay={film.some((frame) => frame.picture !== picture) ? replay : undefined}
              tone={answer.tone}
              word={answer.word}
            />
          )}

          {!isDone && (
            <ActivityBarAction plays disabled={isFilmOn} onPress={tryIt}>
              {press}
            </ActivityBarAction>
          )}
        </>
      )}
    </>
  );
}
