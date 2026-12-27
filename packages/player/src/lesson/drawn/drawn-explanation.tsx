"use client";

import {
  type DrawnExplanation,
  type DrawnExplanationOf,
} from "@zoonk/core/library/drawings/drawn-contract";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowLeading,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { useId } from "react";
import { DrawingBoard } from "../../drawings/drawing-board";
import { DrawingLook } from "../../drawings/drawing-look";
import { type StepOf } from "../steps/lesson-step-view-props";
import { DrawnPicture } from "./drawn-figure";
import { getPlace, movePicture } from "./drawn-frames";
import { DrawnIcon } from "./drawn-icon";
import { DrawnTelling } from "./drawn-telling";
import { DrawnTool } from "./drawn-tool";
import { DrawnTry } from "./drawn-try";
import { DrawnWatch } from "./drawn-watch";
import { useLessonDrawing } from "./use-lesson-drawing";

type Props<TDrawn> = { drawn: TDrawn; step: StepOf<"explanation"> };

function DrawnStill({ drawn, step }: Props<DrawnExplanationOf<"still">>) {
  const labelId = useId();
  const drawing = useLessonDrawing();
  const { look, marks, place, text } = drawn;

  return (
    <DrawnTelling labelId={labelId} marks={step.marks} text={text} title={step.content.title}>
      <DrawnPicture labelId={labelId}>
        <DrawingBoard
          drawing={drawing}
          marks={marks}
          place={place}
          run={{ frames: [movePicture(getPlace(drawing, place).picture)], id: "still" }}
          soundsEnabled={false}
        >
          {look && <DrawingLook drawing={drawing} look={look} />}
        </DrawingBoard>
      </DrawnPicture>
    </DrawnTelling>
  );
}

function DrawnUses({ drawn, step }: Props<DrawnExplanationOf<"uses">>) {
  const labelId = useId();

  return (
    <DrawnTelling
      drawnUnder
      labelId={labelId}
      marks={step.marks}
      text={drawn.text}
      title={step.content.title}
    >
      <ListGroup role="list">
        {drawn.rows.map(({ does, icon, name }) => (
          <ListRow className="min-h-16" key={name} role="listitem">
            <ListRowLeading>
              <DrawnIcon className="size-11" name={icon} size={44} />
            </ListRowLeading>
            <ListRowContent>
              <ListRowTitle className="text-base leading-snug font-semibold">{name}</ListRowTitle>
              <ListRowDescription className="text-sm">{does}</ListRowDescription>
            </ListRowContent>
          </ListRow>
        ))}
      </ListGroup>
    </DrawnTelling>
  );
}

export function DrawnExplanationView({ drawn, step }: Props<DrawnExplanation>) {
  switch (drawn.kind) {
    case "still":
      return <DrawnStill drawn={drawn} step={step} />;
    case "tool":
      return <DrawnTool drawn={drawn} step={step} />;
    case "try":
      return <DrawnTry drawn={drawn} step={step} />;
    case "uses":
      return <DrawnUses drawn={drawn} step={step} />;
    case "watch":
      return <DrawnWatch drawn={drawn} step={step} />;
    default:
      return drawn satisfies never;
  }
}
