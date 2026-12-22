/**
 * The characters on the public site's posters, each pose a picture of its own
 * (`/marketing/cast/<name>.svg`, drawn by `marketing:stills`), so a page never repeats a drawing.
 * The capture script reads this list too, so it imports nothing.
 */
export const CAST = [
  { beltColor: "blue", expression: "cheer", kind: "beep" },
  { beltColor: "blue", expression: "happy", kind: "beep" },
  { beltColor: "blue", expression: "wow", kind: "beep" },
  { beltColor: "blue", expression: "cheer", kind: "noodle" },
  { beltColor: "blue", expression: "happy", kind: "noodle" },
  { beltColor: "blue", expression: "cheer", kind: "otto" },
  { beltColor: "blue", expression: "happy", kind: "otto" },
  { beltColor: "blue", expression: "cheer", kind: "zu" },
  { beltColor: "purple", expression: "happy", kind: "zu" },
  { beltColor: "brown", expression: "kind", kind: "zu" },
  { beltColor: "purple", expression: "proud", kind: "zu" },
  { beltColor: "blue", expression: "sleepy", kind: "zu" },
  { beltColor: "brown", expression: "think", kind: "zu" },
  { beltColor: "red", expression: "wow", kind: "zu" },
  { expression: "defeated", kind: "trickster" },
  { expression: "sly", kind: "trickster" },
  { expression: "smug", kind: "trickster" },
] as const;

type CastPose = (typeof CAST)[number];

type NameOf<Pose> = Pose extends {
  expression: infer Face extends string;
  kind: infer Kind extends string;
}
  ? `${Kind}-${Face}`
  : never;

export type CastName = NameOf<CastPose>;

export function getCastName(pose: CastPose): string {
  return `${pose.kind}-${pose.expression}`;
}
