import { describe, expect, it } from "vitest";
import { type MyWork } from "./list-my-work";
import { type Library, openCourse, planDay } from "./plan-day";

const TODAY = "2026-09-10";
const NOW = `${TODAY}T15:00:00.000Z`;

const PICTURE = { smallUrl: "https://pictures.test/96", url: "https://pictures.test/256" };

type Given = MyWork["work"][number];

function lesson(id: string) {
  return { id, minutes: 12, picture: PICTURE, title: `Lesson ${id}` };
}

const library: Library = {
  courses: new Map([
    [
      "ratios",
      {
        stage: "youngTeens",
        units: [
          { id: "u", lessons: ["1", "2", "3", "4"].map((id) => lesson(id)), title: "Ratios" },
        ],
      },
    ],
  ]),
  lessons: new Map(["1", "2", "3", "4"].map((id) => [id, lesson(id)])),
  lessonsOfItem: new Map([["item-2", ["2"]]]),
  skills: new Map([["percent", { name: "Percentages", picture: null }]]),
  topics: new Map([["item-9", { picture: PICTURE, title: "Angles" }]]),
};

const math: MyWork["subjects"][number] = {
  age: 11,
  courseId: "ratios",
  id: "math",
  isOpen: false,
  key: "math",
  language: null,
  mayGoAhead: false,
  name: { en: "Math" },
  official: null,
  taught: [],
};

function given(id: string, over: Partial<Given> = {}): Given {
  return {
    classSubjectId: "math",
    dueAt: null,
    dueOn: null,
    givenAt: "2026-09-09T15:00:00.000Z",
    givenOn: "2026-09-09",
    id,
    isDone: false,
    isForClass: true,
    isGiven: true,
    isOpen: true,
    isStarted: false,
    kind: "practice",
    lessonId: null,
    opensOn: null,
    path: null,
    repliedAt: null,
    title: id,
    ...over,
  };
}

function taught(day: string, over: Partial<MyWork["subjects"][number]["taught"][number]> = {}) {
  return { day, itemIds: [], photos: [], sessionId: day, topicIds: [], ...over };
}

const due = (day: string) => ({ dueAt: `${day}T23:59:00.000Z`, dueOn: day });

function paper(id: string, over: Partial<Given>): Given {
  return given(id, { isOpen: false, kind: "test", ...over });
}

function done(lessonId: string): Given {
  return given(lessonId, { isDone: true, kind: "lesson", lessonId, title: null });
}

function plan(over: Partial<MyWork>) {
  return planDay({
    library,
    mine: {
      awayOn: [],
      classId: null,
      doneBefore: [],
      events: [],
      isYearOpen: true,
      languages: ["en"],
      now: NOW,
      subjects: [math],
      today: TODAY,
      work: [],
      ...over,
    },
  });
}

const titles = (items: readonly { title: string }[]) => items.map(({ title }) => title);

describe(planDay, () => {
  it("puts the lesson the class is on first, then what's due, soonest first", () => {
    const day = plan({
      work: [
        given("monday", due("2026-09-14")),
        given("class", { kind: "lesson", lessonId: "2", title: null }),
        given("friday", due("2026-09-11")),
        given("any day"),
      ],
    });

    expect(day.top?.title).toBe("Lesson 2");
    expect(titles(day.due)).toStrictEqual(["friday", "monday", "any day"]);
    expect(day.next).toStrictEqual([]);
  });

  it("makes something late simply next, unless the teacher has the class open", () => {
    const work = [
      given("late", due("2026-09-08")),
      given("class", { kind: "lesson", lessonId: "2", title: null }),
    ];

    expect(plan({ work }).top?.title).toBe("late");
    expect(plan({ subjects: [{ ...math, isOpen: true }], work }).top?.title).toBe("Lesson 2");
  });

  it("offers each subject's next lesson when nothing is due, up to one after the class's", () => {
    expect(titles(plan({ work: [done("1")] }).next)).toStrictEqual(["Lesson 2"]);

    const ahead = [done("1"), { ...done("2"), isGiven: false }];

    expect(plan({ work: ahead }).next).toStrictEqual([]);

    expect(
      titles(plan({ subjects: [{ ...math, mayGoAhead: true }], work: ahead }).next),
    ).toStrictEqual(["Lesson 3"]);
  });

  it("puts an open test before everything, and one before its time only on the days to know about", () => {
    const test = (id: string, over: Partial<Given>) => given(id, { kind: "test", ...over });

    const day = plan({
      subjects: [{ ...math, isOpen: true }],
      work: [
        given("class", { kind: "lesson", lessonId: "2", title: null }),
        test("now", due(TODAY)),
        test("friday", { ...due("2026-09-18"), isOpen: false }),
        test("closed", { ...due("2026-09-08"), isOpen: false }),
        test("on paper", { isOpen: false }),
      ],
    });

    expect(day.top).toMatchObject({ isOpen: true, title: "now" });
    expect(day.tests).toMatchObject([{ isOpen: false, title: "friday" }]);
    expect(titles(day.due)).toStrictEqual(["Lesson 2"]);
  });

  it("offers another try as one, never as something to do", () => {
    const again = given("again", { ...due("2026-09-08"), isDone: true, kind: "test" });
    const day = plan({ awayOn: ["2026-09-09"], work: [again] });

    expect(day).toMatchObject({ catchUp: null, due: [], top: null });
    expect(day.tests).toMatchObject([{ isAgain: true, isOpen: true, title: "again" }]);

    // Once they start it, it's a test that's open.
    const started = plan({ work: [{ ...again, isDone: false, isStarted: true }] });

    expect(started).toMatchObject({ tests: [], top: { isAgain: false, title: "again" } });
  });

  it("tells someone who was away of a test on paper, and opens only the one on a screen", () => {
    const day = plan({
      awayOn: ["2026-09-09"],
      work: [
        given("on paper", { isOpen: false, kind: "test" }),
        given("on a screen", { kind: "test" }),
      ],
    });

    expect(day.catchUp?.map(({ items }) => titles(items))).toStrictEqual([["on a screen"]]);
    expect(day.tests).toMatchObject([{ isMissed: true, isOpen: false, title: "on paper" }]);
  });

  it("says when a test on paper is, and says nobody missed one that has no day", () => {
    const day = plan({
      awayOn: ["2026-09-09"],
      work: [
        paper("friday", { ...due("2026-09-11"), givenOn: "2026-09-11" }),
        paper("any day", { givenOn: null }),
        paper("over", { ...due("2026-09-08"), givenOn: "2026-09-08" }),
      ],
    });

    expect(day.tests).toMatchObject([{ dueOn: "2026-09-11", isMissed: false, title: "friday" }]);
    expect(day.top).toBeNull();
  });

  it("puts a test that's open over several days first, and calls it missed only when they were away for all of it", () => {
    const test = (over: Partial<Given>) =>
      given("week test", {
        givenOn: "2026-09-08",
        kind: "test",
        opensOn: "2026-09-08",
        ...due("2026-09-11"),
        ...over,
      });

    const open = plan({ awayOn: ["2026-09-08"], work: [test({})] });

    expect(open).toMatchObject({ catchUp: null, top: { opensOn: "2026-09-08" } });

    const closed = test({ isOpen: false, ...due("2026-09-09") });

    expect(plan({ awayOn: ["2026-09-08"], work: [closed] }).tests).toStrictEqual([]);

    expect(plan({ awayOn: ["2026-09-08", "2026-09-09"], work: [closed] }).tests).toMatchObject([
      { isMissed: true },
    ]);
  });

  it("never offers a lesson written for someone older", () => {
    expect(plan({ subjects: [{ ...math, age: 7 }] }).next).toStrictEqual([]);
  });

  it("gathers what the class did while they were away, in order, and calls none of it due", () => {
    const day = plan({
      awayOn: ["2026-09-08", "2026-09-09", TODAY],
      subjects: [{ ...math, taught: [taught("2026-09-08", { itemIds: ["item-2"] })] }],
      work: [
        given("wednesday", { ...due("2026-09-09"), givenOn: "2026-09-09" }),
        given("before", { ...due("2026-09-11"), givenOn: "2026-09-04" }),
      ],
    });

    expect(day.catchUp?.map(({ day: one, items }) => [one, titles(items)])).toStrictEqual([
      ["2026-09-08", ["Lesson 2"]],
      ["2026-09-09", ["wednesday"]],
    ]);

    expect(day.top?.title).toBe("before");
    expect(day.due).toStrictEqual([]);
  });

  it("shows what was on the board, or at least the topic, and asks for nothing", () => {
    const { catchUp, next } = plan({
      awayOn: ["2026-09-01", "2026-09-07", "2026-09-08", "2026-09-09"],
      subjects: [
        {
          ...math,
          taught: [
            taught("2026-09-01", { photos: ["old.webp"] }),
            taught("2026-09-07", { itemIds: ["item-2"], topicIds: ["item-2"] }),
            taught("2026-09-08", { itemIds: ["item-9"], topicIds: ["item-9"] }),
            taught("2026-09-09", { photos: ["a.webp"] }),
          ],
        },
      ],
      work: [done("2")],
    });

    // The first is over a week old, and the second had a lesson, which they did.
    expect(catchUp).toMatchObject([
      {
        classes: [{ photos: [], picture: PICTURE, title: "Angles" }],
        day: "2026-09-08",
        items: [],
      },
      { classes: [{ photos: ["a.webp"], title: null }], day: "2026-09-09", items: [] },
    ]);

    expect(titles(next)).toStrictEqual(["Lesson 1"]);
  });

  it("forgets the days away once everything of them is done", () => {
    const work = [given("wednesday", { givenOn: "2026-09-09", isDone: true })];

    expect(plan({ awayOn: ["2026-09-09"], work }).catchUp).toBeNull();
  });

  it("shows a teacher's words on work that's done, for a week", () => {
    const work = [
      given("read", { isDone: true, repliedAt: "2026-09-09T12:00:00.000Z" }),
      given("old", { isDone: true, repliedAt: "2026-08-20T12:00:00.000Z" }),
      given("again", { repliedAt: "2026-09-09T12:00:00.000Z" }),
    ];

    const day = plan({ work });

    expect(titles(day.replies)).toStrictEqual(["read"]);
    expect(day.top?.title).toBe("again");
  });

  it("opens nothing once the year is closed", () => {
    expect(plan({ isYearOpen: false, work: [given("one")] })).toMatchObject({
      due: [],
      next: [],
      top: null,
    });
  });
});

describe(openCourse, () => {
  it("counts a lesson from the class diary as where the class is", () => {
    const mine: MyWork = {
      awayOn: [],
      classId: null,
      doneBefore: [],
      events: [],
      isYearOpen: true,
      languages: ["en"],
      now: NOW,
      subjects: [math],
      today: TODAY,
      work: [],
    };

    const subject = { ...math, taught: [taught("2026-09-08", { itemIds: ["item-2"] })] };
    const opened = openCourse({ library, mine, subject });

    expect(opened?.open.map(({ id }) => id)).toStrictEqual(["1", "2", "3"]);
  });

  it("leaves a language to the language itself, and keeps what a teacher gave in it", () => {
    const spanish = { ...math, courseId: "ratios", id: "spanish", key: "course:1", language: "es" };

    const day = plan({
      subjects: [math, spanish],
      work: [
        given("opened", {
          classSubjectId: "spanish",
          isGiven: false,
          isStarted: true,
          kind: "lesson",
          lessonId: "1",
          title: null,
        }),
      ],
    });

    expect(day.top).toBeNull();
    expect(day.next.map(({ subject }) => subject.id)).toStrictEqual(["math"]);
    expect(day.speaking).toMatchObject([{ courseId: "ratios", subject: { id: "spanish" } }]);

    expect(
      plan({ subjects: [math, spanish], work: [given("letter", { classSubjectId: "spanish" })] })
        .top?.title,
    ).toBe("letter");
  });

  it("keeps a path as one thing under the class's own work, and first only without any", () => {
    const stop = (id: string, position: number, over: Partial<Given> = {}) =>
      given(id, {
        isForClass: false,
        path: { goalSkillId: "percent", id: "path", position },
        ...over,
      });

    const path = [stop("first", 0, { isDone: true }), stop("second", 1), stop("third", 2)];
    const onPath = { opens: { assignmentId: "second" }, path: { done: 1, of: 3 } };

    const beside = plan({ work: [...path, given("homework", due("2026-09-20"))] });

    expect(beside.top).toMatchObject({ key: "homework", path: null });
    expect(beside.due).toMatchObject([{ ...onPath, title: "Percentages" }]);

    expect(plan({ work: path })).toMatchObject({ due: [], next: [], top: onPath });
  });
});
