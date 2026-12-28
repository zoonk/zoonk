"use client";
import {
  MAX_SKETCH_POINTS,
  MAX_STROKES,
  MAX_STROKE_POINTS,
  type SketchPoint,
  inkRemaining,
  pointCount,
} from "@zoonk/core/library/activities/sketch-contract";
import { Button } from "@zoonk/ui/components/button";
import { Undo2Icon, XIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import Image from "next/image";
import { type PointerEvent, use, useRef, useState } from "react";
import { LessonPicturePending, useOptionPicture } from "../../lesson/_components/lesson-pictures";
import { LessonStepImage } from "../../lesson/_components/lesson-step-image";
import { LessonQuestion } from "../../lesson/_components/lesson-step-text";
import {
  LessonPlayerRuntimeContext,
  useLessonPlayerConfig,
} from "../../lesson/lesson-player-context";
import { type PlayableLibraryStep } from "../../lesson/lesson-player-types";
import { ActivityCanvas } from "../_components/activity-canvas";
import { ToolHand } from "../_components/tool-hand";
import { type ActivityPractice } from "../_utils/define-activity-renderer";
import { type ActivityRendererProps } from "../activity-renderer";
import { SketchPhotoButton } from "./sketch-photo-button";

type Props = ActivityRendererProps<"sketch">;
type Touch = PointerEvent<SVGSVGElement>;
const PRECISION = 1000;
/** A stroke around, as a pencil goes. */
const HAND_WAY = [
  { x: 90, y: 20 },
  { x: 60, y: 90 },
] as const;

const norm = (value: number) => Math.round(Math.min(1, Math.max(0, value)) * PRECISION) / PRECISION;

function position(event: Touch) {
  const box = event.currentTarget.getBoundingClientRect();

  return {
    x: norm((event.clientX - box.left) / box.width),
    y: norm((event.clientY - box.top) / box.height),
  };
}

function Ink({ strokes }: { strokes: SketchPoint[][] }) {
  return (
    <path
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="0.012"
      d={strokes.map((stroke) => `M${stroke.map(({ x, y }) => `${x} ${y}`).join(" ")}`).join(" ")}
    />
  );
}

function Pad({
  strokes,
  onAnswerChange,
}: {
  strokes: SketchPoint[][];
  onAnswerChange: Props["onAnswerChange"];
}) {
  const t = useExtracted();
  const pointer = useRef<number | null>(null);
  const [line, setLine] = useState<SketchPoint[]>([]);
  const capacity = Math.min(MAX_STROKE_POINTS, MAX_SKETCH_POINTS - pointCount(strokes));
  const full = capacity < 2 || strokes.length >= MAX_STROKES;

  const update = (next: SketchPoint[][]) =>
    onAnswerChange(next.length > 0 ? { kind: "sketch", strokes: next } : null);

  function draw(event: Touch, finish: boolean) {
    if (event.pointerId !== pointer.current) {
      return;
    }

    const point = position(event);
    const last = line.at(-1);

    const next =
      line.length >= capacity || (last && last.x === point.x && last.y === point.y)
        ? line
        : [...line, point];

    if (finish) {
      pointer.current = null;

      if (next.length > 1) {
        update([...strokes, next]);
      }

      setLine([]);
    } else {
      setLine(next);
    }
  }

  return (
    <>
      <svg
        role="img"
        aria-label={t("Drawing pad")}
        viewBox="0 0 1 1"
        className="text-foreground bg-background aspect-square w-full touch-none rounded-xl border select-none"
        // oxlint-disable-next-line zoonk/held-press-control -- A stroke needs a live pointer and its path. A replayed click has neither.
        onPointerDown={(event) => {
          if (full || event.button !== 0 || pointer.current !== null) {
            return;
          }

          event.currentTarget.setPointerCapture(event.pointerId);
          pointer.current = event.pointerId;
          setLine([position(event)]);
        }}
        onPointerMove={(event) => draw(event, false)}
        onPointerUp={(event) => draw(event, true)}
        onLostPointerCapture={(event) => {
          if (pointer.current === event.pointerId) {
            pointer.current = null;
            setLine([]);
          }
        }}
      >
        <Ink strokes={line.length > 0 ? [...strokes, line] : strokes} />
      </svg>
      {strokes.length === 0 && line.length === 0 && (
        <ToolHand className="top-1/3 left-1/3" through={HAND_WAY} />
      )}
      {strokes.length > 0 && (
        <Button
          aria-label={t("Undo")}
          className="absolute inset-e-1.5 bottom-1.5"
          disabled={line.length > 0}
          onClick={() => update(strokes.slice(0, -1))}
          size="icon"
          variant="ghost"
        >
          <Undo2Icon aria-hidden="true" />
        </Button>
      )}
      {full && <p role="status">{t("Drawing pad full. Undo a stroke to keep drawing.")}</p>}
    </>
  );
}

function Picture({
  step,
  name,
  alt,
}: {
  step: PlayableLibraryStep;
  name: "reference" | "construction";
  alt: string;
}) {
  const { image, pending } = useOptionPicture(step, name);

  if (!image) {
    return pending ? <LessonPicturePending /> : <span className="text-sm">{alt}</span>;
  }

  return (
    <LessonStepImage image={image} kind="option" className="max-h-full w-auto bg-transparent" />
  );
}

export function SketchCanvas({
  content,
  answer,
  readings,
  phase,
  labelId,
  onAnswerChange,
  reopened,
  step,
}: Props & { reopened?: string; step?: PlayableLibraryStep }) {
  const t = useExtracted();
  const { adapters } = useLessonPlayerConfig();
  const current = use(LessonPlayerRuntimeContext)?.screen.step;
  const source = step ?? current;
  const drawing = readings?.kind === "sketch" ? readings : answer;
  const thumbnail = readings?.kind === "sketch" ? readings.thumbnail : undefined;
  const strokes = drawing?.kind === "sketch" ? drawing.strokes : [];

  const picture = (name: "reference" | "construction") =>
    source ? (
      <Picture step={source} name={name} alt={content.fields[name].alt} />
    ) : (
      content.fields[name].alt
    );

  if (phase === "checked") {
    return (
      <ActivityCanvas
        labelId={labelId}
        className="grid grid-cols-2 gap-4 text-center text-sm font-medium"
      >
        <div>
          <div className="bg-background mb-2 flex h-28 justify-center rounded-xl border p-2">
            {thumbnail ? (
              <Image
                alt={t("Your drawing")}
                unoptimized
                width={96}
                height={96}
                className="object-contain"
                src={`data:image/jpeg;base64,${thumbnail}`}
              />
            ) : (
              <svg
                role="img"
                aria-label={t("Your drawing")}
                viewBox="0 0 1 1"
                className="size-full"
              >
                <Ink strokes={strokes} />
              </svg>
            )}
          </div>
          {t("Your drawing")}
        </div>
        <div>
          <div className="bg-background mb-2 flex min-h-28 items-center justify-center rounded-xl border p-2 [&_img]:size-24">
            {picture("construction")}
          </div>
          {t("Example from the lesson")}
        </div>
      </ActivityCanvas>
    );
  }

  return (
    <ActivityCanvas labelId={labelId}>
      <div className="flex min-h-28 items-center justify-center [&_img]:size-28">
        {picture("reference")}
      </div>
      <div className="relative mx-auto w-full max-w-80">
        {answer?.kind === "sketchPhoto" ? (
          <>
            <Image
              alt={t("Your drawing")}
              className="aspect-square w-full object-contain"
              height={320}
              src={`/api/files/${answer.pathname}`}
              unoptimized
              width={320}
            />
            <Button
              aria-label={t("Remove photo")}
              className="absolute inset-e-1.5 bottom-1.5"
              onClick={() => onAnswerChange(null)}
              size="icon"
              variant="outline"
            >
              <XIcon aria-hidden="true" />
            </Button>
          </>
        ) : (
          <>
            <Pad onAnswerChange={onAnswerChange} strokes={strokes} />
            {adapters.uploadSketch && source && (
              <SketchPhotoButton onPhoto={onAnswerChange} reopened={reopened} stepId={source.id} />
            )}
          </>
        )}
      </div>
    </ActivityCanvas>
  );
}
export const practice: ActivityPractice<"sketch"> = {
  distance: (_, answer) =>
    answer?.kind === "sketchPhoto"
      ? 0
      : inkRemaining(answer?.kind === "sketch" ? answer.strokes : []),
  result: ({ fields }) => ({
    title: (id) => <LessonQuestion id={id}>{fields.comparison}</LessonQuestion>,
  }),
};
