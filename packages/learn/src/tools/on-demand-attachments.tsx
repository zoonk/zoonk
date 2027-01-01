import { type ToolBoxState } from "./use-tool-box";

/** The box holds material, or has something to say about it. */
export function hasToolMaterial(box: ToolBoxState): boolean {
  return box.attached.length > 0 || box.material.failure !== null || box.capped;
}
