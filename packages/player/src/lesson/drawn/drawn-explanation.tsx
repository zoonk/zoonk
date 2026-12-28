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
import { LessonRichText } from "@zoonk/learn/rich-text/lesson-rich-text";
import { UserRoundIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId } from "react";
import { DrawingBoard } from "../../drawings/drawing-board";
import { DrawingLook } from "../../drawings/drawing-look";
import { useLessonPlayerConfig } from "../lesson-player-context";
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

/** Last, so a line that's ready after the screen shows moves nothing. */
function OwnUse({ line }: { line: string }) {
  const t = useExtracted();

  return (
    <ListRow className="min-h-16" role="listitem">
      <ListRowLeading>
        <span
          aria-label={t("Your example")}
          className="bg-muted text-muted-foreground flex size-11 items-center justify-center rounded-full"
          role="img"
        >
          <UserRoundIcon aria-hidden="true" className="size-5" />
        </span>
      </ListRowLeading>
      <ListRowContent>
        <ListRowTitle className="text-base leading-snug font-normal">
          <LessonRichText text={line} />
        </ListRowTitle>
      </ListRowContent>
    </ListRow>
  );
}

function DrawnUses({ drawn, step }: Props<DrawnExplanationOf<"uses">>) {
  const labelId = useId();
  const own = useLessonPlayerConfig().exampleLines.get(step.id);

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
        {own && <OwnUse line={own} />}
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
