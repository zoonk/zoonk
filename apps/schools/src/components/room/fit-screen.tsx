"use client";

import { SchoolLink } from "@/components/app/school-link";
import { type BoardLesson } from "@zoonk/core/schools/room/board-lesson";
import { LessonScreenView } from "@zoonk/player/lesson/lesson-screen-view";
import { useLayoutEffect, useRef, useState } from "react";

/** The width a lesson's screen is drawn for. */
const DRAWN_FOR = 640;

/** A lesson's screen as large as the room's screen lets it be, whole and with nothing to scroll. */
export function FitScreen({
  beat,
  lesson,
  turn,
}: Pick<React.ComponentProps<typeof LessonScreenView>, "beat" | "turn"> & {
  lesson: BoardLesson["lesson"];
}) {
  const room = useRef<HTMLDivElement>(null);
  const screen = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);

  useLayoutEffect(() => {
    const [around, inside] = [room.current, screen.current];

    if (!around || !inside) {
      return;
    }

    // Transforms don't change what's measured here, so growing it never asks to grow it again.
    const watcher = new ResizeObserver(() =>
      setScale(
        Math.min(
          around.clientWidth / DRAWN_FOR,
          around.clientHeight / Math.max(1, inside.offsetHeight),
        ),
      ),
    );

    watcher.observe(around);
    watcher.observe(inside);
    return () => watcher.disconnect();
  }, []);

  return (
    <div className="flex min-h-0 flex-1 items-center justify-center overflow-hidden" ref={room}>
      <div
        className="shrink-0"
        ref={screen}
        style={{ transform: `scale(${scale})`, width: DRAWN_FOR }}
      >
        <LessonScreenView beat={beat} lesson={lesson} linkComponent={SchoolLink} turn={turn} />
      </div>
    </div>
  );
}
