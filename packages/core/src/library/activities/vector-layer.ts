import { z } from "zod";

/** One filled or stroked path of a piece of artwork. */
export const vectorLayerSchema = z
  .strictObject({ color: z.string(), path: z.string(), stroke: z.number() })
  .meta({ id: "SceneLayer" });

export function layer(path: string, color: string, stroke = 0) {
  return { color, path, stroke };
}
