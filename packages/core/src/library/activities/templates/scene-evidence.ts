import { type SceneFields, type SceneRow, type SceneVariant } from "../scene-contract";
import { features } from "./scene-kit";

export function same(a: number[], b: number[]) {
  return (
    a.length === b.length &&
    new Set(a).size === a.length &&
    b.every((i) => a.includes(i)) &&
    new Set(b).size === b.length
  );
}

export function reference(fields: SceneFields, variant: SceneVariant, row: SceneRow) {
  const key = fields.switches
    .map((control, i) =>
      control.kind === "distance" || control.kind === "action" ? "0" : row.positions[i],
    )
    .join("");

  return variant.rows.find((item) => item.positions === key) ?? row;
}

export function effects(fields: SceneFields, variant: SceneVariant, row: SceneRow) {
  const base = reference(fields, variant, row);

  return fields.things.flatMap(({ item }, i) => {
    const value = features[item][row.states[i] ?? -1];
    const before = fields.timing === "predict" ? 0 : features[item][base.states[i] ?? -1];
    return value === before ? [] : [i];
  });
}
