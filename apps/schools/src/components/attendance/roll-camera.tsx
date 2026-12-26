"use client";

import { CARD_SIDES } from "@/camera/use-card-reader";
import { type Roll } from "@zoonk/core/schools/attendance/see-roll";
import { RoomCamera } from "../room/room-camera";

/** The class holds up its cards, any side up, and the phone goes over them. */
export default function RollCamera({
  onSeen,
  seen,
  students,
}: {
  onSeen: (enrollmentIds: string[]) => void;
  seen: ReadonlySet<string>;
  students: Roll["students"];
}) {
  return (
    <RoomCamera
      answeredIds={seen}
      className="aspect-3/4 max-h-[55dvh] w-full rounded-2xl sm:aspect-video"
      isOn
      most={CARD_SIDES}
      onRead={(cards) => onSeen(cards.map(({ enrollmentId }) => enrollmentId))}
      round="roll"
      students={students.map((student) => ({ ...student, isAway: false }))}
    />
  );
}
