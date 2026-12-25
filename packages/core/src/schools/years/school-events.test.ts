import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type SchoolWorld, makeSchoolWorld } from "../_test-utils/school-world";
import { askSchool, changeSchool } from "../access/run-school-capability";
import { listChildren } from "../families/list-children";
import { getMyDay } from "../student/get-my-day";
import { getWeek } from "../teaching/get-week";
import { addSchoolDays } from "./change-days";

/** Friday, September 18, in the morning. */
const FRIDAY = new Date("2026-09-18T14:00:00Z");
const SATURDAY = "2026-09-19";
const MONDAY = "2026-09-21";
const TUESDAY = "2026-09-22";

let world: SchoolWorld;

const add = (day: string, title: string) =>
  world.as("principal", () =>
    changeSchool(addSchoolDays, {
      from: day,
      kind: "event",
      title,
      to: day,
      yearId: world.home.yearId,
    }),
  );

describe("something a school does on a day", () => {
  beforeEach(async () => {
    vi.useFakeTimers({ now: FRIDAY, toFake: ["Date"] });
    world = await makeSchoolWorld();

    await add(SATURDAY, "Science fair");
    await add(MONDAY, "Museum, bring a hat");
    await add(TUESDAY, "Photo day");
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("reaches families for the week ahead, students for their next day, and teachers over the day", async () => {
    const [children, day, week] = [
      await world.as("mother", () => askSchool(listChildren, {})),
      await world.as("student", getMyDay),
      await world.as("mathTeacher", () => getWeek({ day: SATURDAY, firstWeekday: 1 })),
    ];

    const coming = children.status === "ready" ? children.data[0]?.coming : [];

    expect(coming?.map(({ day: on, kind, title }) => [on, kind, title])).toStrictEqual([
      [SATURDAY, "event", "Science fair"],
      [MONDAY, "event", "Museum, bring a hat"],
      [TUESDAY, "event", "Photo day"],
    ]);

    expect(day).toMatchObject({
      data: {
        events: [
          { day: SATURDAY, title: "Science fair" },
          { day: MONDAY, title: "Museum, bring a hat" },
        ],
      },
    });

    expect(week.status === "ready" ? week.data.days.at(-1) : null).toStrictEqual({
      date: SATURDAY,
      events: ["Science fair"],
      holiday: null,
    });
  });
});
