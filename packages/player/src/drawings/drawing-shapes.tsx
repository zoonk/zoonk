"use client";

import { type LessonDrawing } from "@zoonk/core/library/drawings/lesson-drawing";
import { getOwner } from "@zoonk/core/library/drawings/plain-shapes";
import { cn } from "@zoonk/ui/lib/utils";
import { useId, useLayoutEffect, useRef } from "react";
import { inkCss } from "./_utils/drawing-ink";
import { type PaintedShape, type PaintedShapeOf, getCenter } from "./_utils/painted-shapes";

function strokeProps(
  { cap, dash, join, stroke, strokeWidth = 1 }: PaintedShapeOf<"box" | "path">,
  scale: number,
) {
  return stroke
    ? {
        strokeDasharray: dash?.map((length) => length * scale).join(" "),
        strokeLinecap: cap,
        strokeLinejoin: join,
        strokeWidth: strokeWidth * scale,
      }
    : {};
}

function arc(radius: number, end: string): string {
  return `A${radius} ${radius} 0 0 1 ${end}`;
}

type Corners = NonNullable<PaintedShapeOf<"box">["corners"]>;

function cornersPath({ height, width, x, y }: PaintedShapeOf<"box">, corners: Corners): string {
  const [topLeft = 0, topRight = 0, bottomRight = 0, bottomLeft = 0] = corners;
  const [right, bottom] = [x + width, y + height];

  return [
    `M${x + topLeft} ${y}H${right - topRight}`,
    arc(topRight, `${right} ${y + topRight}`),
    `V${bottom - bottomRight}`,
    arc(bottomRight, `${right - bottomRight} ${bottom}`),
    `H${x + bottomLeft}`,
    arc(bottomLeft, `${x} ${bottom - bottomLeft}`),
    `V${y + topLeft}`,
    arc(topLeft, `${x + topLeft} ${y}`),
    "Z",
  ].join("");
}

function BoxShape({ scale, shape }: { scale: number; shape: PaintedShapeOf<"box"> }) {
  const style = { fill: inkCss(shape.fill), stroke: inkCss(shape.stroke) };
  const stroke = strokeProps(shape, scale);

  return shape.corners ? (
    <path d={cornersPath(shape, shape.corners)} style={style} {...stroke} />
  ) : (
    <rect
      height={Math.max(0, shape.height)}
      rx={shape.round}
      style={style}
      width={Math.max(0, shape.width)}
      x={shape.x}
      y={shape.y}
      {...stroke}
    />
  );
}

const TEXT_ANCHOR = { end: 1, middle: 0.5 };
const SERIF = "Georgia, 'Times New Roman', serif";

type Look = Pick<PaintedShapeOf<"text">, "font" | "size" | "text" | "weight">;

const unitWidths = new Map<string, number>();

/** A moving picture grows its words in steps, so their width is measured once and scaled. */
function measureText(element: SVGTextElement, { font, size, text, weight }: Look): number {
  const key = [font, weight, text].join("|");
  const known = unitWidths.get(key);

  if (known !== undefined) {
    return known * size;
  }

  const width = element.getComputedTextLength();

  if (document.fonts.status === "loaded") {
    unitWidths.set(key, width / size);
  }

  return width;
}

/** A font that draws the words wider than the server measured them is squeezed back into their room. */
function TextShape({ shape }: { shape: PaintedShapeOf<"text"> }) {
  const words = useRef<SVGTextElement>(null);
  const { anchor, color, font, halo, size, text, underline, weight, width, x, y } = shape;

  useLayoutEffect(() => {
    const element = words.current;

    if (!element) {
      return;
    }

    element.removeAttribute("textLength");

    if (measureText(element, { font, size, text, weight }) > width + 1) {
      element.setAttribute("textLength", String(width));
    }
  }, [font, size, text, weight, width]);

  return (
    <text
      className={font === "mono" ? "font-mono" : undefined}
      fontSize={size}
      fontWeight={weight}
      lengthAdjust="spacingAndGlyphs"
      paintOrder="stroke"
      ref={words}
      strokeLinejoin="round"
      strokeWidth={halo?.width}
      style={{
        fill: inkCss(color),
        fontFamily: font === "serif" ? SERIF : undefined,
        stroke: halo && inkCss(halo.color),
      }}
      textAnchor={anchor}
      textDecoration={underline && "underline"}
      x={x + width * (anchor ? TEXT_ANCHOR[anchor] : 0)}
      y={y}
    >
      {text}
    </text>
  );
}

type Icons = LessonDrawing["icons"];

function DrawnShape({ icons, scale, shape }: { icons: Icons; scale: number; shape: PaintedShape }) {
  switch (shape.kind) {
    case "box":
      return <BoxShape scale={scale} shape={shape} />;
    case "image": {
      const icon = icons[shape.icon];

      return icon ? (
        <image
          className={shape.gray && "grayscale"}
          height={shape.height}
          href={icon.url}
          width={shape.width}
          x={shape.x}
          y={shape.y}
        />
      ) : null;
    }
    case "path":
      return (
        <path
          d={shape.outline}
          style={{ fill: inkCss(shape.fill), stroke: inkCss(shape.stroke) }}
          {...strokeProps(shape, scale)}
        />
      );
    case "text":
      return <TextShape shape={shape} />;
    default:
      return shape satisfies never;
  }
}

function turnOf(shape: PaintedShape): string | undefined {
  if (!shape.turn) {
    return undefined;
  }

  const { x, y } =
    shape.pivot ?? (shape.kind === "path" ? { x: 0, y: 0 } : getCenter({ height: 0, ...shape }));

  return `rotate(${shape.turn.toFixed(2)} ${x.toFixed(2)} ${y.toFixed(2)})`;
}

const INVISIBLE = 0.01;

/** `nodding`: the things that can be touched, when a ring around each would be in the way. */
export function DrawingShapes({
  icons,
  nodding,
  scale = 1,
  shapes,
}: {
  icons: Icons;
  nodding?: ReadonlySet<string>;
  scale?: number;
  shapes: readonly PaintedShape[];
}) {
  const clipPrefix = useId();

  return shapes
    .filter((shape) => (shape.opacity ?? 1) > INVISIBLE)
    .map((shape) => {
      const { clip, id, opacity } = shape;
      const clipId = `${clipPrefix}${id}`.replaceAll(/[^\w-]/gu, "_");

      return (
        <g
          className={cn(nodding?.has(getOwner(id)) && "drawing-nod")}
          clipPath={clip && `url(#${clipId})`}
          key={id}
          opacity={opacity}
        >
          {clip && (
            <clipPath id={clipId}>
              <rect height={clip.height} rx={clip.round} width={clip.width} x={clip.x} y={clip.y} />
            </clipPath>
          )}
          <g transform={turnOf(shape)}>
            <DrawnShape icons={icons} scale={scale} shape={shape} />
          </g>
        </g>
      );
    });
}
