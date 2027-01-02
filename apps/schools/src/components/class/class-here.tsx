"use client";

import { getRollPath } from "@/lib/school-paths";
import { usePhoneTaken } from "@/offline/use-phone-rolls";
import { type SeenClass } from "@zoonk/core/schools/day/see-class";
import { HereChip } from "../look/here-chip";

/** Who's here of a class today, by what this phone just took before what the school says. */
export function ClassHere({
  attendance: { day, slot, taken },
  classId,
  isAsked,
}: {
  attendance: NonNullable<SeenClass["attendance"]>;
  classId: string;
  /** The cover asks for it while nobody took it, so nothing else does. */
  isAsked: boolean;
}) {
  const shown = usePhoneTaken({ classId, day, slot }) ?? taken;

  return shown || !isAsked ? (
    <HereChip href={getRollPath({ classId, day, from: "class", slot })} taken={shown} />
  ) : null;
}
