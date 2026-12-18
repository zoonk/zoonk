import { drawShapes } from "@zoonk/core/library/activities/templates/shapes";
import { useSentenceSpace } from "@zoonk/learn/_utils/locale";
import { useMeasuredWidth } from "@zoonk/ui/hooks/use-measured-width";
import { useLayoutEffect } from "react";
import { touchesBox } from "../_utils/drawing-label";
import { keyedByPosition } from "../_utils/position-keys";

type Primitive = NonNullable<ReturnType<typeof drawShapes>>[number];

const FILL_OPACITY = 0.45;
const DRAWING_WIDTH = 320;
const MIN_LABEL_PIXELS = 12;

const tones = {
  accent: "text-viz-accent",
  background: "text-background",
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
    case "ellipse":
      return <ellipse {...fill} cx={x} cy={y} rx={item.rx} ry={item.ry} />;
    case "rectangle":
      return <rect {...fill} x={x} y={y} width={item.width} height={item.height} />;
    case "line":
      return (
        <line
          {...style}
          stroke="currentColor"
          strokeWidth={2}
          x1={x}
          y1={y}
          x2={item.x2}
          y2={item.y2}
        />
      );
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

export function ModelShapes({
  shapes,
  values,
}: {
  shapes: Parameters<typeof drawShapes>[0];
  values: Parameters<typeof drawShapes>[1];
}) {
  const space = useSentenceSpace();
  const items = drawShapes(shapes, values) ?? [];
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
        </svg>
      </div>
      <p aria-live="polite" className="sr-only">
        {items.flatMap((item) => item.description ?? []).join(space)}
      </p>
    </>
  );
}
