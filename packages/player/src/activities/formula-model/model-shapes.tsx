import { drawShapes } from "@zoonk/core/library/activities/templates/shapes";
import { useSentenceSpace } from "@zoonk/learn/_utils/locale";
import { useMeasuredWidth } from "@zoonk/ui/hooks/use-measured-width";
import { useLayoutEffect } from "react";
import { DrawingLayers } from "../_components/drawing-layers";
import { touchesBox } from "../_utils/drawing-label";
import { keyedByPosition } from "../_utils/position-keys";

type Primitive = NonNullable<ReturnType<typeof drawShapes>>[number];

const FILL_OPACITY = 0.45;

const ARROW_LENGTH = 9;
const ARROW_HALF_WIDTH = 5;
const DRAWING_WIDTH = 320;

const BRACKETS = [
  { offset: -6, x: 90 },
  { offset: 6, x: 230 },
];

const MIN_LABEL_PIXELS = 12;

const tones = {
  accent: "text-viz-accent",
  background: "text-background",
  highlight: "text-viz-highlight",
  ink: "text-foreground",
  secondary: "text-viz-secondary",
};

function separateTitleAndTick(drawing: HTMLDivElement) {
  const labels = [...drawing.querySelectorAll("text")].map((node) => ({
    box: DOMRect.fromRect(node.getBBox()),
    node,
    numeric: /^[+−-]?\p{N}/u.test(node.textContent.trim()),
  }));

  const tick = labels.filter((label) => label.numeric).toSorted((a, b) => a.box.top - b.box.top)[0];

  for (const { box, node, numeric } of labels) {
    if (tick && !numeric && box.top <= tick.box.top && touchesBox(box, tick.box)) {
      const gap = tick.box.height / 2;
      const shift = tick.box.right + gap - box.left;
      const top = Math.max(0, -box.top);
      node.setAttribute("transform", `translate(${shift} ${top})`);
    } else {
      node.removeAttribute("transform");
    }
  }
}

/** A head at the line's end, pointing along it; nothing for a line of no length. */
function arrowHead({ x, x2, y, y2 }: { x: number; x2: number; y: number; y2: number }) {
  const length = Math.hypot(x2 - x, y2 - y);

  if (length === 0) {
    return null;
  }

  const along = { x: (x2 - x) / length, y: (y2 - y) / length };
  const base = { x: x2 - along.x * ARROW_LENGTH, y: y2 - along.y * ARROW_LENGTH };
  const side = { x: -along.y * ARROW_HALF_WIDTH, y: along.x * ARROW_HALF_WIDTH };

  return [
    `${x2},${y2}`,
    `${base.x + side.x},${base.y + side.y}`,
    `${base.x - side.x},${base.y - side.y}`,
  ].join(" ");
}

/** `minLabelSize`: the smallest font size, in the drawing's units, that still draws a 12px label. */
function PrimitiveMark({ item, minLabelSize }: { item: Primitive; minLabelSize: number }) {
  const { color, x, y, opacity, tone } = item;
  const style = color ? { color, opacity } : { className: tones[tone], opacity };

  const fill = {
    ...style,
    fill: "currentColor",
    fillOpacity: tone === "background" ? 1 : FILL_OPACITY,
    stroke: "currentColor",
    strokeWidth: 2,
  };

  switch (item.kind) {
    case "part":
      return (
        <g opacity={opacity} transform={`translate(${x} ${y})`}>
          <DrawingLayers layers={item.layers} />
        </g>
      );
    case "ellipse":
      return <ellipse {...fill} cx={x} cy={y} rx={item.rx} ry={item.ry} />;
    case "rectangle":
      return <rect {...fill} x={x} y={y} width={item.width} height={item.height} />;
    case "line": {
      const head = item.arrow ? arrowHead({ x, x2: item.x2, y, y2: item.y2 }) : null;

      return (
        <g {...style}>
          <line stroke="currentColor" strokeWidth={2} x1={x} y1={y} x2={item.x2} y2={item.y2} />
          {head && <polygon fill="currentColor" points={head} />}
        </g>
      );
    }
    case "text":
      return (
        <text
          {...style}
          fill="currentColor"
          fontSize={Math.max(item.size, minLabelSize)}
          x={x}
          y={y}
        >
          {item.text}
        </text>
      );
    default:
      return item satisfies never;
  }
}

type Target = { minY?: number; maxY?: number; y: number; tone: "right" | "wrong" };

function ShapesFigure({ items, target }: { items: readonly Primitive[]; target?: Target }) {
  const space = useSentenceSpace();
  const { measured, ref, width } = useMeasuredWidth<HTMLDivElement>();
  const minLabelSize = measured ? (MIN_LABEL_PIXELS * DRAWING_WIDTH) / width : 0;

  useLayoutEffect(() => {
    const drawing = ref.current;

    if (!drawing) {
      return;
    }

    const place = () => separateTitleAndTick(drawing);
    place();
    document.fonts.addEventListener("loadingdone", place);
    return () => document.fonts.removeEventListener("loadingdone", place);
  });

  return (
    <>
      <div className="mx-auto w-full max-w-sm" ref={ref}>
        <svg aria-hidden="true" className="block w-full" viewBox="0 0 320 200">
          {keyedByPosition(items, (item) => item.kind).map(({ item, key }) => (
            <PrimitiveMark key={key} item={item} minLabelSize={minLabelSize} />
          ))}
          {target && (
            <g className="text-success-text">
              {target.tone === "right" &&
                target.minY !== undefined &&
                target.maxY !== undefined &&
                BRACKETS.map(({ x, offset }) => (
                  <path
                    key={x}
                    d={["M", x, target.minY, "h", offset, "V", target.maxY, "h", -offset].join(" ")}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={3}
                  />
                ))}
              <circle
                cx={160}
                cy={target.y}
                r={5}
                className={target.tone === "right" ? "fill-success-text" : "fill-destructive-text"}
                strokeWidth={1}
                stroke="var(--background)"
              />
            </g>
          )}
        </svg>
      </div>
      <p aria-live="polite" className="sr-only">
        {items.flatMap((item) => item.description ?? []).join(space)}
      </p>
    </>
  );
}

export function ModelShapes({
  target,
  shapes,
  values,
}: {
  target?: Target;
  shapes: Parameters<typeof drawShapes>[0];
  values: Parameters<typeof drawShapes>[1];
}) {
  return <ShapesFigure target={target} items={drawShapes(shapes, values) ?? []} />;
}
