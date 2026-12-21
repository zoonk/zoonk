export function DrawingLayers({
  layers,
}: {
  layers: readonly { path: string; color: string; stroke: number }[];
}) {
  return (
    <g strokeLinecap="round" strokeLinejoin="round">
      {layers.map(({ color, path, stroke }) => {
        const ink = color === "ink" ? "currentColor" : color;

        return (
          <path
            key={path + stroke}
            d={path}
            fill={stroke ? "none" : ink}
            stroke={stroke ? ink : "none"}
            strokeWidth={stroke}
          />
        );
      })}
    </g>
  );
}
