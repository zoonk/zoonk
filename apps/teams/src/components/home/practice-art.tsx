import { type PracticePerson } from "@zoonk/core/teams/pictures/read-practice-person";
import { type FaceLook } from "../look/face/face-look";
import { READY_LOOKS } from "../look/face/ready-looks";
import { PracticeFace } from "../look/practice-face";

const LOOKS: Readonly<Record<string, FaceLook | undefined>> = READY_LOOKS;

/** Whom some of our own practices are with, for a page that shows them before anybody made one. */
export const ANGRY_CUSTOMER = {
  age: 58,
  gender: "woman",
  name: "Diane Foster",
  readyId: "sofa-arrived-torn",
} as const satisfies PracticePerson;

export const HARD_FEEDBACK = {
  age: 29,
  gender: "woman",
  name: "Lina Costa",
  readyId: "hard-feedback",
} as const satisfies PracticePerson;

export const TOO_EXPENSIVE = {
  age: 51,
  gender: "woman",
  name: "Helen Brandt",
  readyId: "too-expensive",
} as const satisfies PracticePerson;

/** Whom somebody practices with, drawn the same everywhere. */
export function PracticeArt({ size, who }: { size: string; who: PracticePerson }) {
  return <PracticeFace look={LOOKS[who.readyId ?? ""]} person={who} size={size} />;
}
