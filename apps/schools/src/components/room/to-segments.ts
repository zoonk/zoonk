import { type RoomRun } from "@/lib/room/room-run";
import { type TaskSegment } from "@zoonk/learn/_components/task-header";

/** A run's questions along the top: asked, on now and to come. */
export function toSegments({ asked, length }: RoomRun): TaskSegment[] {
  return Array.from({ length }, (_, index) => {
    if (index === asked.length - 1) {
      return "current";
    }

    return index < asked.length ? "done" : "ahead";
  });
}
