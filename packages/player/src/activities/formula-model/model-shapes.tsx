import { drawShapes } from "@zoonk/core/library/activities/templates/shapes";
import { keyedByPosition } from "../_utils/position-keys";

type Primitive = NonNullable<ReturnType<typeof drawShapes>>[number];

const FILL_OPACITY = 0.45;

const tones = {
  accent: "text-viz-accent",
  background: "text-background",
  ink: "text-foreground",
  secondary: "text-viz-secondary",
};

function PrimitiveMark({ item }: { item: Primitive }) {
  const { x, y, opacity, tone } = item;
  const style = { className: tones[tone], opacity };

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
        <text {...style} fill="currentColor" fontSize={item.size} x={x} y={y}>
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
  const items = drawShapes(shapes, values) ?? [];

  return (
    <svg
      aria-label={[shapes.alt, ...items.map((item) => item.description)].filter(Boolean).join(" ")}
      aria-live="polite"
      className="mx-auto w-full max-w-sm"
      role="img"
      viewBox="0 0 320 200"
    >
      {keyedByPosition(items, (item) => item.kind).map(({ item, key }) => (
        <PrimitiveMark key={key} item={item} />
      ))}
    </svg>
  );
}
