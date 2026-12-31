import { type PracticePerson } from "@zoonk/core/teams/pictures/read-practice-person";
import { type FaceLook } from "../look/face/face-look";
import { READY_LOOKS } from "../look/face/ready-looks";
import { PracticeFace } from "../look/practice-face";

const LOOKS: Readonly<Record<string, FaceLook | undefined>> = READY_LOOKS;

/** Whom somebody practices with, drawn the same everywhere. */
export function PracticeArt({ size, who }: { size: string; who: PracticePerson }) {
  return <PracticeFace look={LOOKS[who.readyId ?? ""]} person={who} size={size} />;
}
