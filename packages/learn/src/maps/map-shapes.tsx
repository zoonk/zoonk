import { type BaseMapDrawing } from "@zoonk/core/library/activities/base-maps/base-map-drawing";
import { cn } from "@zoonk/ui/lib/utils";

type MapRegion = BaseMapDrawing["regions"][number];

export function MapShapes({
  children,
  className,
  drawing,
  fill,
  insetClassName,
  seaClassName,
}: {
  children?: React.ReactNode;
  className?: string;
  drawing: Pick<BaseMapDrawing, "insets" | "regions" | "sphere">;
  fill: (region: MapRegion) => string | null;
  insetClassName?: string;
  seaClassName?: string;
}) {
  return (
    <>
      {drawing.sphere && seaClassName && <path className={seaClassName} d={drawing.sphere} />}

      <g className={className} strokeLinejoin="round">
        {drawing.regions.map((region) => {
          const regionClass = fill(region);

          return regionClass === null ? null : (
            <path
              className={regionClass}
              d={region.path}
              data-region={region.id}
              key={region.id}
              strokeWidth={0.75}
              vectorEffect="non-scaling-stroke"
            />
          );
        })}
      </g>

      {children}

      {insetClassName &&
        drawing.insets.map((inset) => (
          <rect
            className={cn("fill-none", insetClassName)}
            height={inset.height}
            key={`${inset.x}-${inset.y}`}
            strokeWidth={1}
            vectorEffect="non-scaling-stroke"
            width={inset.width}
            x={inset.x}
            y={inset.y}
          />
        ))}
    </>
  );
}
