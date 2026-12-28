"use client";

import { type DrawnExplanationOf } from "@zoonk/core/library/drawings/drawn-contract";
import { useId } from "react";
import { noAnswer, toCanvasContent } from "../../activities/_utils/explore-canvas";
import { WATCHED_CLASS } from "../../activities/_utils/watched-class";
import { BrowserCanvas, CanvasBoundary } from "../../activities/browser-canvas";
import { isDrawnDone } from "../_utils/drawn-steps";
import { useLessonPlayer } from "../lesson-player-context";
import { type StepOf } from "../steps/lesson-step-view-props";
import { DrawnTelling } from "./drawn-telling";

type Props = { drawn: DrawnExplanationOf<"tool">; step: StepOf<"explanation"> };

/** Nobody taps a rhythm that's only heard, so how close a tap has to be says nothing. */
const HEARD_ONCE = { rounds: 1, toleranceMs: 0 };

function toShownTool({ drawn: { rhythm }, step }: Props) {
  if (rhythm) {
    return toCanvasContent({ fields: { ...rhythm, ...HEARD_ONCE }, template: "rhythmTapper" });
  }

  return step.content.explore ? toCanvasContent(step.content.explore) : null;
}

/** They read what's about to happen, press, and the tool does it. Why comes only once it's over. */
export function DrawnTool({ drawn, step }: Props) {
  const labelId = useId();
  const { actions, state } = useLessonPlayer();
  const { after, text, word } = drawn;
  const content = toShownTool({ drawn, step });

  return (
    <DrawnTelling
      drawnUnder
      labelId={labelId}
      marks={step.marks}
      text={text}
      title={step.content.title}
    >
      {content && (
        <div className={WATCHED_CLASS}>
          <CanvasBoundary>
            <BrowserCanvas
              preview
              answer={null}
              content={content}
              expected={null}
              labelId={labelId}
              onAnswerChange={noAnswer}
              phase="answering"
              shown={{
                isDone: isDrawnDone(state, step.id),
                line: after,
                onDone: () => actions.finishDrawnPlay(step.id),
                word,
              }}
            />
          </CanvasBoundary>
        </div>
      )}
    </DrawnTelling>
  );
}
