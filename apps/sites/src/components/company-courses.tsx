"use client";

import { usePageProgress } from "@/lib/use-page-progress";
import { CourseFinder } from "@zoonk/learner-web/company/course-finder";
import { useFirstValue } from "@zoonk/ui/hooks/use-first-value";
import { type ComponentProps, useState } from "react";
import { Arrives } from "./arrives";

const CHECK_MS = 5000;
/** What isn't written by now isn't coming. */
const ARRIVES_WITHIN_MS = 600_000;

type Courses = ComponentProps<typeof CourseFinder>["courses"];

/** Whoever watches them come finds each new one after the others, so nothing they're about to press moves. */
function useKeptOrder({ arriving, courses }: { arriving: boolean; courses: Courses }): Courses {
  const watched = useFirstValue(arriving);
  const [order, setOrder] = useState(() => courses.map(({ id }) => id));
  const added = courses.map(({ id }) => id).filter((id) => !order.includes(id));

  if (added.length > 0) {
    setOrder([...order, ...added]);
  }

  return watched
    ? order.flatMap((id) => courses.find((course) => course.id === id) ?? [])
    : courses;
}

/** A company's courses, which can still be being written: they arrive a few at a time, over a minute or more. */
export function CompanyCourses({
  arriving,
  courses,
  progress,
  room,
  since,
  ...page
}: ComponentProps<typeof CourseFinder> & {
  /** Part of what the page will have isn't there yet. */
  arriving: boolean;
  progress: string;
  /** What holds the first courses' place while there are none. */
  room: React.ReactNode;
  /** When the writing began. */
  since: string | null;
}) {
  const kept = useKeptOrder({ arriving, courses });

  const wait = usePageProgress({
    active: arriving && since !== null,
    intervalMs: CHECK_MS,
    progress,
    since: since ?? undefined,
    timeoutMs: ARRIVES_WITHIN_MS,
  });

  return courses.length === 0 && room && wait.status === "polling" ? (
    room
  ) : (
    <Arrives>
      <CourseFinder {...page} courses={kept} />
    </Arrives>
  );
}
