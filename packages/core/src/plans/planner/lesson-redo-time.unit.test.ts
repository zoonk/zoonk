import { describe, expect, it } from "vitest";
import { addLessonRedos, removeLessonRedos } from "../_utils/lesson-redos";
import { reserveLessonRedoTime } from "./lesson-redo-time";
import { fromIsoDate } from "./plan-calendar";
import { parsePlanSettings } from "./plan-state";
import { type PlanDay, getLessonCapacity } from "./schedule-units";

const REDO = { from: "2026-10-01", id: "redo", lessonId: "lesson", minutes: 5 };
const STUDY: PlanDay["shape"] = { events: [], minutes: 20, open: true, phase: 0, share: 1 };

describe(reserveLessonRedoTime, () => {
  it("defers a redo to the next study day when the first one's minutes are spoken for", () => {
    const shortDay = { ...STUDY, minutes: 5 };

    const settings = addLessonRedos(parsePlanSettings({}), [
      { ...REDO, minutes: 4 },
      { ...REDO, id: "next", lessonId: "other lesson", minutes: 4 },
    ]);

    const result = reserveLessonRedoTime({
      days: [
        { date: fromIsoDate(REDO.from), shape: shortDay },
        { date: fromIsoDate("2026-10-02"), shape: shortDay },
      ],
      settings,
    });

    expect(result.days.map(getLessonCapacity)).toStrictEqual([1, 1]);
    expect(result.unscheduled).toStrictEqual([]);
  });

  it("takes the redo's minutes on the first study day with room for teaching outside a mock", () => {
    const settings = addLessonRedos(parsePlanSettings({}), [REDO]);

    const result = reserveLessonRedoTime({
      days: [
        { date: fromIsoDate("2026-09-30"), shape: STUDY },
        { date: fromIsoDate("2026-10-01"), shape: { ...STUDY, minutes: 0 } },
        {
          date: fromIsoDate("2026-10-02"),
          shape: {
            ...STUDY,
            events: [{ key: "mock", kind: "mock", minutes: 20, replacesDay: true, title: "Mock" }],
          },
        },
        { date: fromIsoDate("2026-10-03"), shape: { ...STUDY, reserved: 3 } },
        { date: fromIsoDate("2026-10-04"), shape: STUDY },
      ],
      settings,
    });

    expect(result.days.map(getLessonCapacity)).toStrictEqual([20, 0, 0, 12, 20]);
    expect(result.unscheduled).toStrictEqual([]);
  });

  it("keeps time already spent on a redo without placing it again, even after a retry or undo", () => {
    const settings = parsePlanSettings({
      lessonRedos: [{ ...REDO, completedOn: REDO.from, status: "done" }],
    });

    const retried = addLessonRedos(settings, [REDO, { ...REDO, id: "next" }]);

    const undone = removeLessonRedos(removeLessonRedos(retried, { changeId: REDO.id }), {
      changeId: "next",
    });

    const result = reserveLessonRedoTime({
      days: [
        { date: fromIsoDate(REDO.from), shape: STUDY },
        { date: fromIsoDate("2026-10-02"), shape: STUDY },
      ],
      settings: undone,
    });

    expect(result.days.map(getLessonCapacity)).toStrictEqual([15, 20]);
  });

  it("places a redo on the first day with lesson time left after writing and a checkpoint", () => {
    const settings = addLessonRedos(parsePlanSettings({}), [REDO]);

    const checkpoint = {
      key: "checkpoint",
      kind: "checkpoint" as const,
      minutes: 6,
      replacesDay: false,
      title: "Checkpoint",
    };

    const result = reserveLessonRedoTime({
      days: [
        { date: fromIsoDate(REDO.from), shape: { ...STUDY, writtenMinutes: 20 } },
        {
          date: fromIsoDate("2026-10-02"),
          shape: { ...STUDY, events: [checkpoint], writtenMinutes: 10 },
        },
        { date: fromIsoDate("2026-10-03"), shape: { ...STUDY, writtenMinutes: 15 } },
      ],
      settings,
    });

    expect(result.days.map(getLessonCapacity)).toStrictEqual([0, 4, 0]);
    expect(result.dates.get(REDO.id)).toBe("2026-10-03");
    expect(result.unscheduled).toStrictEqual([]);
  });
});
