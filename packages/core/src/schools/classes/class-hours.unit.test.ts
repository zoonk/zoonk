import { describe, expect, it } from "vitest";
import { type Cycle } from "../places/place-schema";
import { readHours, writeHours } from "./class-hours";

const WEEKLY: Cycle = { by: "week", weeks: 1 };
const TWO_WEEKS: Cycle = { by: "week", weeks: 2 };
const AB: Cycle = { by: "classDay", days: 2 };

const show = (language: string, text: string, cycle: Cycle = WEEKLY) => {
  const { meets, unread } = readHours({ cycle, language, text });
  return [...meets.map(({ day, ends, starts }) => `${day} ${starts}-${ends}`), ...unread];
};

describe("hours typed the way a school says them", () => {
  it.each([
    ["en", "Mon and Wed at 9:00", ["1 09:00-09:50", "3 09:00-09:50"]],
    [
      "en",
      "Mondays, Wednesdays 9:00-9:45 and Fridays at 1:30",
      ["1 09:00-09:45", "3 09:00-09:45", "5 13:30-14:20"],
    ],
    [
      "en",
      "Mon–Fri 8am to 8:40am",
      ["1 08:00-08:40", "2 08:00-08:40", "3 08:00-08:40", "4 08:00-08:40", "5 08:00-08:40"],
    ],
    ["en", "thu 7:00-7:50 PM", ["4 19:00-19:50"]],
    ["en", "tue 9, 11", ["2 09:00-09:50", "2 11:00-11:50"]],
    ["pt", "seg e qua às 7h30; sexta 10h", ["1 07:30-08:20", "3 07:30-08:20", "5 10:00-10:50"]],
    ["pt", "2ª e 4ª 13h às 13h50", ["1 13:00-13:50", "3 13:00-13:50"]],
    ["pt", "2a e 4a às 7h10", ["1 07:10-08:00", "3 07:10-08:00"]],
    [
      "pt",
      "segunda a sexta 7h",
      ["1 07:00-07:50", "2 07:00-07:50", "3 07:00-07:50", "4 07:00-07:50", "5 07:00-07:50"],
    ],
    ["es", "lunes y miércoles a las 9:00", ["1 09:00-09:50", "3 09:00-09:50"]],
    [
      "es",
      "lunes a jueves de 8:00 a 8:45",
      ["1 08:00-08:45", "2 08:00-08:45", "3 08:00-08:45", "4 08:00-08:45"],
    ],
    ["fr", "lundi et jeudi à 9h15", ["1 09:15-10:05", "4 09:15-10:05"]],
    ["fr", "lundi 9 h, mardi 10 h 15 à 11 h", ["1 09:00-09:50", "2 10:15-11:00"]],
    ["fr", "lundi 8h 10h", ["1 08:00-08:50", "1 10:00-10:50"]],
    ["de", "Mo und Do um 8.00", ["1 08:00-08:50", "4 08:00-08:50"]],
    ["it", "lunedì e giovedì alle 9:00", ["1 09:00-09:50", "4 09:00-09:50"]],
    ["pl", "poniedziałek i środa 9:00", ["1 09:00-09:50", "3 09:00-09:50"]],
    ["tr", "Pazartesi ve Çarşamba 9:00", ["1 09:00-09:50", "3 09:00-09:50"]],
    ["ja", "月曜日 9時30分", ["1 09:30-10:20"]],
    ["ko", "월요일 9시", ["1 09:00-09:50"]],
  ])("%s: %s", (language, text, hours) => {
    expect(show(language, text)).toStrictEqual(hours);
  });

  it("reads A and B days, and the two weeks of an English timetable", () => {
    expect(show("en", "A 9:00, B 10:15", AB)).toStrictEqual(["1 09:00-09:50", "2 10:15-11:05"]);
    expect(show("en", "Day B at 9", AB)).toStrictEqual(["2 09:00-09:50"]);

    expect(show("en", "Week 1 Mon 9:00, week 2 Tue 9:00", TWO_WEEKS)).toStrictEqual([
      "1 09:00-09:50",
      "9 09:00-09:50",
    ]);

    expect(show("en", "Mon A 9:00, Mon 11:00", TWO_WEEKS)).toStrictEqual([
      "1 09:00-09:50",
      "1 11:00-11:50",
      "8 11:00-11:50",
    ]);
  });

  it.each(["en", "pt", "es", "fr", "de", "it", "pl", "tr", "ja", "ko"])(
    "%s: reads back what it writes",
    (language) => {
      const nine = { ends: "09:50", starts: "09:00" };
      const late = { ends: "14:20", starts: "13:30" };

      const cycles = [
        [WEEKLY, [1, 3, 5]],
        [TWO_WEEKS, [1, 9, 12]],
        [AB, [1, 2]],
      ] as const;

      for (const [cycle, days] of cycles) {
        const meets = days.map((day, index) => ({ day, ...(index === 0 ? nine : late) }));
        const text = writeHours({ cycle, language, meets });

        expect({ text, ...readHours({ cycle, language, text }) }).toStrictEqual({
          meets,
          text,
          unread: [],
        });
      }
    },
  );

  it("says what it couldn't read instead of guessing", () => {
    expect(show("en", "Mon at 9, after lunch Tue")).toStrictEqual([
      "1 09:00-09:50",
      "after",
      "lunch",
    ]);

    expect(show("en", "Mon and Wed")).toStrictEqual(["Mon and Wed"]);
    expect(show("en", "9:00")).toStrictEqual(["9:00"]);
    expect(show("en", "Tue 25:00")).toHaveLength(1);
    expect(show("en", "")).toStrictEqual([]);
  });
});
