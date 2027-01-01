import { describe, expect, it } from "vitest";
import { type CourseUnit } from "../../library/courses/load-course-lessons";
import { type DayItem } from "./day-contract";
import { type LessonState, planTopics } from "./plan-subject";

const LESSONS_EACH = 2;
const TOPICS = ["a", "b", "c", "d", "e", "f", "g"];

const units: CourseUnit[] = TOPICS.map((id) => ({
  id,
  lessons: Array.from({ length: LESSONS_EACH }, (_, index) => ({
    id: `${id}${index + 1}`,
    minutes: 3,
    picture: null,
    title: `${id}${index + 1}`,
  })),
  title: id,
}));

function toItem({ id, minutes, picture, title }: CourseUnit["lessons"][number]) {
  return {
    dueOn: null,
    hasWords: false,
    isAgain: false,
    isMissed: false,
    isOpen: true,
    isStarted: false,
    key: id,
    kind: "lesson",
    minutes,
    opens: { assignmentId: id },
    opensOn: null,
    path: null,
    picture,
    subject: { id: "s", key: "math", language: null, name: { en: "Math" } },
    title,
  } satisfies DayItem;
}

/** What the page shows, as "topic place done". */
function plan({
  lessonOn,
  states,
}: {
  lessonOn: string | null;
  states: Partial<Record<string, LessonState>>;
}) {
  return planTopics({ getState: (id) => states[id] ?? "ahead", lessonOn, toItem, units }).map(
    ({ done, id, place }) => `${id} ${place} ${done}`,
  );
}

describe(planTopics, () => {
  it("starts from the topic they're on, shows three ahead and puts the last one they had first", () => {
    const states = {
      a1: "done",
      a2: "done",
      b1: "done",
      b2: "done",
      c1: "done",
      c2: "next",
    } as const;

    expect(plan({ lessonOn: "c2", states })).toStrictEqual([
      "c now 1",
      "d ahead 0",
      "e ahead 0",
      "f ahead 0",
      "b earlier 2",
      "a earlier 2",
    ]);
  });

  it("leaves out what a student was moved past, and keeps what they did before being moved back", () => {
    expect(plan({ lessonOn: "e1", states: { a1: "done", e1: "next" } })).toStrictEqual([
      "e now 0",
      "f ahead 0",
      "g ahead 0",
      "a earlier 1",
    ]);

    const back = { b1: "next", d1: "done", d2: "done" } as const;

    expect(plan({ lessonOn: "b1", states: back })).toStrictEqual([
      "b now 0",
      "c ahead 0",
      "e ahead 0",
      "f ahead 0",
      "d earlier 2",
    ]);
  });

  it("stays on the topic while its next lesson is being written, and has none once all is done", () => {
    expect(plan({ lessonOn: "b1", states: { a1: "done", a2: "done" } })[0]).toBe("b now 0");

    const all = Object.fromEntries(
      units.flatMap(({ lessons }) => lessons.map(({ id }) => [id, "done" as const])),
    );

    expect(plan({ lessonOn: null, states: all }).map((line) => line.split(" ")[1])).toStrictEqual(
      TOPICS.map(() => "earlier"),
    );
  });
});
