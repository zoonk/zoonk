"use client";

import { type DrawnExplanationOf } from "@zoonk/core/library/drawings/drawn-contract";
import { type LessonDrawing } from "@zoonk/core/library/drawings/lesson-drawing";
import { QuestionPages } from "@zoonk/learn/_components/question-pages";
import { playSound } from "@zoonk/ui/lib/sounds";
import { useEffect, useEffectEvent, useId, useState } from "react";
import { startActivityAudio } from "../../activities/_utils/activity-audio";
import { InteractiveStepLayout } from "../../components/step-layouts";
import { getSpotsPicture } from "../../drawings/_utils/drawing-moves";
import { DrawingBoard } from "../../drawings/drawing-board";
import { type DrawingFrame, type DrawingRun } from "../../drawings/use-drawing-run";
import { isDrawnDone } from "../_utils/drawn-steps";
import { useLessonPlayer, useLessonPlayerConfig } from "../lesson-player-context";
import { type StepOf } from "../steps/lesson-step-view-props";
import { DrawnFigure } from "./drawn-figure";
import { getPlace, movePicture, playPlace, slowDown } from "./drawn-frames";
import { DrawnPlayAction } from "./drawn-play-action";
import { DrawnResult } from "./drawn-result";
import { DrawnTask } from "./drawn-task";
import {
  type Attempt,
  type AttemptAction,
  getTryAnswer,
  getTryMoves,
  reduceAttempt,
} from "./drawn-try-state";
import { useLessonDrawing } from "./use-lesson-drawing";

/** Someone who stops half way through a try may be lost, so it's answered as it is. */
const LOST_MS = 7000;

function getFrames({
  attempt: { place, stage },
  drawing,
  touches,
}: {
  attempt: Attempt;
  drawing: LessonDrawing;
  /** Touching the drawing is the try, so the thing goes to its place first. */
  touches: boolean;
}): DrawingFrame[] {
  const at = getPlace(drawing, place);

  if (stage === "open") {
    return [movePicture(at.picture)];
  }

  if (stage === "replaying") {
    return slowDown(playPlace(at));
  }

  return touches ? [movePicture(at.picture), ...playPlace(at)] : playPlace(at);
}

function toRun(input: Parameters<typeof getFrames>[0]): DrawingRun {
  const { attempt, drawing, touches } = input;
  const startsOver = attempt.stage !== "open" && (!touches || attempt.stage === "replaying");

  return {
    frames: getFrames(input),
    from: startsOver ? getPlace(drawing, attempt.place).picture : undefined,
    id: String(attempt.run),
  };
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

  const [made, setMade] = useState<Attempt | null>(null);

  const opening: Attempt = isDone
    ? { place: drawn.works.places[0] ?? drawn.start, run: 0, stage: "answered" }
    : { place: drawn.start, run: 0, stage: "open" };

  const attempt = made ?? opening;

  const act = (action: AttemptAction) => setMade((last) => reduceAttempt(last ?? opening, action));

  const { ask, press, text } = drawn;
  const { place, stage } = attempt;
  const { film, moves } = getPlace(drawing, place);
  const answer = getTryAnswer(drawn, place);
  const isSaid = stage === "answered" || stage === "replaying";
  const isFilmOn = film.length > 0 && (stage === "running" || stage === "replaying");
  const canMove = !isDone && !isFilmOn;

  const settle = () => {
    act({ drawing, drawn, type: "settled" });

    if (stage === "running" && answer?.isDone) {
      actions.finishDrawnPlay(step.id);

      if (answer.tone === "right") {
        playSound("right", { silent: !soundsEnabled });
      }
    }
  };

  const stop = useEffectEvent(() => act({ type: "stopped" }));

  useEffect(() => {
    if (stage === "half") {
      const timer = setTimeout(stop, LOST_MS);
      return () => clearTimeout(timer);
    }
  }, [stage]);

  const tryIt = () => {
    void startActivityAudio();
    act({ type: "pressed" });
  };

  const replay = () => {
    void startActivityAudio();
    act({ type: "replayed" });
  };

  const allowed = canMove ? getTryMoves(drawn, moves) : [];
  const onlyPress = press !== null && getTryMoves(drawn, moves).length === 0;

  const pressDrawing = () => {
    if (!isFilmOn) {
      (isDone ? replay : tryIt)();
    }
  };

  return (
    <>
      <InteractiveStepLayout className="gap-5 [@media(41rem<=height<46rem)]:gap-4 [@media(height<41rem)]:gap-3">
        <QuestionPages fillsPage support={<DrawnTask ask={ask} id={labelId} text={text} />}>
          <DrawnFigure
            className="order-first [@media(41rem<=height<46rem)]:py-3"
            labelId={labelId}
            onClick={onlyPress ? pressDrawing : undefined}
          >
            <DrawingBoard
              drawing={drawing}
              hints={!isSaid && !isFilmOn}
              moves={allowed}
              onMove={(to) => act({ drawn, place: to, type: "moved" })}
              onSettled={settle}
              place={place}
              run={toRun({ attempt, drawing, touches: press === null })}
              spotsPicture={getSpotsPicture({ drawing, hasPlayed: isSaid, place })}
            />
          </DrawnFigure>
        </QuestionPages>
      </InteractiveStepLayout>

      {isSaid && answer && (
        <DrawnResult
          isReplaying={stage === "replaying"}
          line={answer.line}
          onReplay={film.length > 0 ? replay : undefined}
          tone={answer.tone}
          word={answer.word}
        />
      )}

      {press !== null && !isDone && (
        <DrawnPlayAction disabled={isFilmOn} onPress={tryIt}>
          {press}
        </DrawnPlayAction>
      )}
    </>
  );
}
