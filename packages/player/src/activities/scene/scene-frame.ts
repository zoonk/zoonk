import { type ActivityAnswer } from "@zoonk/core/library/activities/activity-answer-schema";
import { type ActivityContentFor } from "@zoonk/core/library/activities/activity-templates";

export type Fields = ActivityContentFor<"scene">["fields"];
export type Frame = Extract<ActivityAnswer, { kind: "scene" }>["frames"][number];
export type View = NonNullable<Fields["rounds"][number]["views"]>[number];

export function switched(frame: Frame, views: View[], index: number, position: number) {
  const positions = frame.positions.slice(0, index) + position + frame.positions.slice(index + 1);
  const before = views.find((entry) => entry.positions === frame.positions);
  const after = views.find((entry) => entry.positions === positions);

  const keep = (i: number) =>
    JSON.stringify([before?.drawings[i], before?.references[i]]) ===
    JSON.stringify([after?.drawings[i], after?.references[i]]);

  return {
    ...frame,
    marked: frame.marked.filter(keep),
    none: frame.none && Boolean(before?.drawings.every((_, i) => keep(i))),
    positions,
    rejected: frame.rejected.filter(keep),
  };
}

export function choose(frame: Frame, index: number, yes: boolean) {
  const marked = frame.marked.filter((i) => i !== index);
  const rejected = frame.rejected.filter((i) => i !== index);

  if (yes && !frame.marked.includes(index)) {
    marked.push(index);
  }

  if (!yes && !frame.rejected.includes(index)) {
    rejected.push(index);
  }

  return { ...frame, marked, none: false, rejected };
}
