import { MS_PER_DAY } from "@zoonk/utils/date";
import { describe, expect, it } from "vitest";
import { judgeWords } from "./line-recall";
import {
  type LineForm,
  type ReturningLine,
  orderReviewWords,
  pickReturningLines,
} from "./pick-returning-lines";
import { moveSchedule } from "./word-schedule";

const TODAY = new Date("2026-03-10");
const day = (count: number) => new Date(TODAY.getTime() + count * MS_PER_DAY);

const word = (
  id: string,
  dueOn: Date | null,
  { recalledOn = null as Date | null, stage = 0 } = {},
) => ({ dueOn, id, learnedAt: day(-30), recalledOn, stage, text: id });

const line = (form: LineForm, text: string, ...wordIds: string[]): ReturningLine => ({
  form,
  size: text.split(" ").length,
  stepId: `${form}:${text}`,
  text,
  wordIds: new Set(wordIds),
});

const judge = (
  recall: { asked: string; isRight: boolean; language?: string; made: string[] },
  texts: string[],
) =>
  Object.fromEntries(
    judgeWords({
      recall: { language: "it", ...recall },
      words: texts.map((text) => ({ text })),
    }).map(({ isRight, word: { text } }) => [text, isRight]),
  );

const recalls = (language: string, made: string, taught: string) =>
  judge({ asked: made, isRight: true, language, made: [made] }, [taught]);

describe(judgeWords, () => {
  it("judges each word by itself, in the form it was taught", () => {
    const words = ["un caffè", "per favore", "grazie", "vorrei", "favore del"];

    expect(
      judge(
        {
          asked: "Vorrei un caffè, per favore.",
          isRight: false,
          made: ["Vorrei un tè, per favore"],
        },
        words,
      ),
    ).toStrictEqual({ "per favore": true, "un caffè": false, vorrei: true });

    expect(
      judge({ asked: "Un caffè", isRight: true, made: ["Un espresso, grazie"] }, words),
    ).toStrictEqual({ grazie: true });
  });

  it("finds a noun with another article or none, and never a word that only looks like it", () => {
    expect(recalls("it", "Vorrei un caffè", "il caffè")).toStrictEqual({ "il caffè": true });
    expect(recalls("de", "Kaffee, bitte", "der Kaffee")).toStrictEqual({ "der Kaffee": true });
    expect(recalls("it", "Dell'acqua, grazie", "l'acqua")).toStrictEqual({ "l'acqua": true });
    expect(recalls("de", "Wo ist er?", "das ist")).toStrictEqual({});
    expect(recalls("it", "È comodo", "como")).toStrictEqual({});
    expect(recalls("ja", "いいえ", "いい")).toStrictEqual({});
  });

  it("finds a word in a line without spaces", () => {
    expect(
      judge({ asked: "お水をください", isRight: false, language: "ja", made: ["お水 を"] }, [
        "お水",
        "ください",
      ]),
    ).toStrictEqual({ お水: true, ください: false });
  });
});

describe(moveSchedule, () => {
  it("moves a word on once a day, by at least the days it was remembered", () => {
    const due = word("a", TODAY);
    const next = moveSchedule({ isRight: true, today: TODAY, word: due });

    expect(next).toStrictEqual({ dueOn: day(3), recalledOn: TODAY, stage: 1 });
    expect(moveSchedule({ isRight: true, today: TODAY, word: { ...due, ...next } })).toBeNull();

    expect(
      moveSchedule({
        isRight: true,
        today: TODAY,
        word: word("b", day(-14), { recalledOn: day(-15) }),
      }),
    ).toStrictEqual({ dueOn: day(14), recalledOn: TODAY, stage: 3 });
  });

  it("starts a missed word over, even after a right answer the same day", () => {
    const strong = word("a", day(30), { recalledOn: TODAY, stage: 4 });

    expect(moveSchedule({ isRight: false, today: TODAY, word: strong })).toStrictEqual({
      dueOn: day(1),
      recalledOn: TODAY,
      stage: 0,
    });
  });
});

describe(pickReturningLines, () => {
  it("never repeats a line or a kind in a row, and only recognizes a word nothing has the learner make", () => {
    const words = ["a", "b", "c", "d"].map((text) => word(text, TODAY));

    const picked = pickReturningLines({
      count: 10,
      lines: [
        line("build", "a b", "a", "b"),
        line("say", "a b", "a", "b"),
        line("build", "c", "c"),
        line("hear", "a", "a"),
        line("hear", "d", "d"),
        line("reply", "c e", "c"),
      ],
      seed: "",
      timesEach: 2,
      words,
    });

    expect(picked.map((item) => item.form)).toStrictEqual(["build", "reply", "hear", "build"]);
  });

  it("fills a Review with words from before the schedule only when nothing else can", () => {
    const forms = ["build", "reply", "say", "write"] as const;
    const old = ["a", "b", "c", "d", "e"].map((text) => word(text, null));

    const soon = ["f", "g"].map((text) => word(text, day(2), { recalledOn: day(-1), stage: 1 }));

    const pick = (words: ReturnType<typeof word>[]) =>
      pickReturningLines({
        count: 5,
        lines: words.flatMap(({ id }, index) => line(forms[index % forms.length] ?? "say", id, id)),
        seed: "",
        words: orderReviewWords({ today: TODAY, words }),
      }).map(({ text }) => text);

    expect(pick([...old, ...soon]).toSorted()).toStrictEqual(["a", "b", "c", "f", "g"]);
    expect(pick(old).toSorted()).toStrictEqual(["a", "b", "c", "d", "e"]);
  });
});
