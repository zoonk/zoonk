import { type ActivityContentFor } from "@zoonk/core/library/activities/activity-templates";
import { ToolHand } from "../_components/tool-hand";

type Variable = ActivityContentFor<"formulaModel">["fields"]["variables"][number];

export const THUMB_RADIUS = 14;

/** Along the slider and back. */
const HAND_WAY = [
  { x: 32, y: 0 },
  { x: 60, y: 0 },
] as const;

/** On the first slider's thumb until the learner moves it. `inset` is where its track starts. */
export function SliderHand({
  control,
  inset,
  value,
}: {
  control: Variable | undefined;
  inset: number;
  value: number | undefined;
}) {
  if (!control || control.choices || control.control) {
    return null;
  }

  const { initial, max, min } = control;

  if (value !== undefined && value !== initial) {
    return null;
  }

  const share = String((initial - min) / (max - min));
  const left = `calc(${String(inset)}px + (100% - ${String(inset + THUMB_RADIUS)}px) * ${share})`;

  return <ToolHand className="top-11" style={{ left }} through={HAND_WAY} />;
}
