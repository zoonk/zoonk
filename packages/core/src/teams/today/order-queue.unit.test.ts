import { describe, expect, it } from "vitest";
import { orderQueue } from "./order-queue";
import { type TodayItem } from "./see-today";

const TODAY = new Date("2026-06-03");

const course = (title: string, more: Partial<TodayItem> = {}): TodayItem => ({
  atTime: null,
  chapter: null,
  dueOn: null,
  givenBy: null,
  id: title,
  isExcused: false,
  isRequired: false,
  isStarted: false,
  kind: "training",
  language: null,
  lessons: null,
  minutes: null,
  nextLessonId: null,
  picture: null,
  situationId: null,
  title,
  trainingId: title,
  waitsFor: null,
  waitsForPerson: null,
  who: null,
  words: null,
  ...more,
});

type Waiting = Parameters<typeof orderQueue>[0];

const NOTHING: Waiting["mine"] = {
  answers: [],
  comingBack: [],
  finished: [],
  leavesOn: null,
  month: null,
  nowOwns: null,
  open: [],
  returns: 0,
  returnsLater: false,
  toShow: [],
  today: TODAY,
};

const about = (id: string) => ({ id, picture: null, title: id });

const listKinds = (waiting: Partial<Waiting>) =>
  orderQueue({
    home: { decisions: [], today: TODAY },
    mine: NOTHING,
    newPeople: [],
    questions: [],
    ...waiting,
  }).map((entry) => entry.kind);

describe("the one queue of each person", () => {
  it("puts whoever is stopped first, and what an AI wrote after every person and every law", () => {
    const kinds = listKinds({
      home: {
        decisions: [
          {
            id: "claude",
            kind: "proposal",
            since: new Date("2026-05-01"),
            title: "A",
            via: "Claude",
            what: "course",
          },
          { ...about("draft"), kind: "draft", since: new Date("2026-04-01") },
          { ...about("lifting"), keeper: null, kind: "stillRight" },
          {
            kind: "join",
            people: [{ email: "tessa@finch.example", group: null, id: "t", name: "Tessa" }],
          },
        ],
        today: TODAY,
      },
      mine: { ...NOTHING, open: [course("Refunds", { dueOn: TODAY })] },
    });

    expect(kinds).toStrictEqual(["join", "given", "stillRight", "draft", "proposal"]);
  });

  it("has a question about a course once", () => {
    const kinds = listKinds({
      home: {
        decisions: [
          { from: null, id: "q", isWrong: false, kind: "note", title: "Lifting", words: "How?" },
        ],
        today: TODAY,
      },
      questions: [
        {
          answer: null,
          answerBy: null,
          from: "Nina Park",
          id: "q",
          title: "Lifting",
          words: "How?",
        },
      ],
    });

    expect(kinds).toStrictEqual(["question"]);
  });

  it("never opens on something only somebody else can finish", () => {
    const [first] = orderQueue({
      home: { decisions: [], today: TODAY },
      mine: {
        ...NOTHING,
        open: [
          course("Show your notes", { kind: "task", waitsForPerson: "Leo" }),
          course("Refunds"),
        ],
      },
      newPeople: [],
      questions: [],
    });

    expect(first).toMatchObject({ item: { title: "Refunds" } });
  });
});
