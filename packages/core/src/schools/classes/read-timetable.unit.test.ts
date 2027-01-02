import { describe, expect, it } from "vitest";
import { type Cycle } from "../places/place-schema";
import { joinTimetables, makeEmptyTimetable, toSubjectMeets, toTimetable } from "./class-timetable";
import { readTimetable } from "./read-timetable";

const WEEKLY: Cycle = { by: "week", weeks: 1 };
const AB: Cycle = { by: "classDay", days: 2 };

const toSubjects = (names: string) => names.split(", ").map((name) => ({ id: name, name }));

const BRAZIL = toSubjects(
  "Língua Portuguesa, Matemática, Ciências, História, Geografia, Arte, Educação Física, Língua Inglesa, Ensino Religioso, Computação",
);

const STATES = toSubjects(
  "English Language Arts, Mathematics, Science, Social Studies, Physical Education",
);

const read = ({
  cycle = WEEKLY,
  language = "pt",
  lines,
  subjects = BRAZIL,
  week = 1,
}: {
  cycle?: Cycle;
  language?: string;
  lines: string[];
  subjects?: typeof BRAZIL;
  week?: number;
}) => {
  const found = readTimetable({
    bells: makeEmptyTimetable([]),
    cycle,
    language,
    subjects,
    text: lines.join("\n"),
    week,
  });

  return (
    found && {
      rows: found.rows.map(({ ends, starts, subjects: has }) =>
        [`${starts}-${ends}`, ...Object.entries(has).map(([day, name]) => `${day} ${name}`)].join(
          ", ",
        ),
      ),
      unread: found.unread,
    }
  );
};

describe("a class's week pasted from a school's own spreadsheet", () => {
  it("reads the days across and the times down, in the short names a school uses", () => {
    expect(
      read({
        lines: [
          "6º A\t\t\t\t\t",
          "Horário\tSegunda\tTerça\tQuarta-feira\tQuinta\tSexta",
          "7h30 às 8h20\tPort.\tMat\tMatemática\tEd. Física\tInglês",
          "8h20 às 9h10\tPORTUGUÊS\tCiên\tMat - Ana\tGeo\tReligião",
          "9h10\tRecreio\tRecreio\tRecreio\tRecreio\tRecreio",
          "9h30 às 10h20\tHist\tArtes\t\tLP\tComp.",
        ],
      }),
    ).toStrictEqual({
      rows: [
        "07:30-08:20, 1 Língua Portuguesa, 2 Matemática, 3 Matemática, 4 Educação Física, 5 Língua Inglesa",
        "08:20-09:10, 1 Língua Portuguesa, 2 Ciências, 3 Matemática, 4 Geografia, 5 Ensino Religioso",
        "09:30-10:20, 1 História, 2 Arte, 4 Língua Portuguesa, 5 Computação",
      ],
      unread: [],
    });
  });

  it("gives lessons that are only numbered the times on the screen, and says what it didn't get", () => {
    expect(
      read({
        lines: [
          "\t2ª feira\t3ª feira",
          "1ª aula\tMatemática\tRobótica",
          "2ª aula\tCiências\tHistória",
        ],
      }),
    ).toStrictEqual({
      rows: ["07:30-08:20, 1 Matemática", "08:20-09:10, 1 Ciências, 2 História"],
      unread: ["Robótica"],
    });
  });

  it("keeps the place of a numbered lesson nobody has, or that this class doesn't know", () => {
    expect(
      read({ lines: ["\tSegunda\tTerça", "1\tRobótica\t", "2\t\t", "3\tMatemática\tCiências"] }),
    ).toStrictEqual({
      rows: ["07:30-08:20", "08:20-09:10", "09:10-10:00, 1 Matemática, 2 Ciências"],
      unread: ["Robótica"],
    });
  });

  it("leaves out a break written once across the week, and says what else it didn't get", () => {
    expect(
      read({
        lines: [
          "\tSegunda\tTerça",
          "7h30 às 8h20\tMat\tMat",
          "8h20 às 8h40\tIntervalo\t",
          "8h40 às 9h30\tRobótica\t",
        ],
      }),
    ).toStrictEqual({
      rows: ["07:30-08:20, 1 Matemática, 2 Matemática", "08:40-09:30"],
      unread: ["Robótica"],
    });
  });

  it("puts what's pasted in the week that's on the screen, beside what the other one has", () => {
    const cycle: Cycle = { by: "week", weeks: 2 };

    expect(read({ cycle, lines: ["\tSegunda\tTerça", "8h\tMat\tHist"], week: 2 })).toStrictEqual({
      rows: ["08:00-08:50, 8 Matemática, 9 História"],
      unread: [],
    });

    const eight = { ends: "08:50", starts: "08:00" };

    expect(
      joinTimetables(
        [
          { ...eight, subjects: { 1: "art" } },
          { ends: "09:40", starts: "08:50", subjects: {} },
        ],
        [{ ...eight, subjects: { 8: "math" } }],
      ),
    ).toStrictEqual([{ ...eight, subjects: { 1: "art", 8: "math" } }]);
  });

  it("turns a table with the days down and the times across", () => {
    expect(
      read({
        language: "en",
        lines: ["\t8:00 AM - 8:45 AM\t1:15 PM", "Monday\tMath\tELA", "Tuesday\tScience\tP.E."],
        subjects: STATES,
      }),
    ).toStrictEqual({
      rows: [
        "08:00-08:45, 1 Mathematics, 2 Science",
        "13:15-14:05, 1 English Language Arts, 2 Physical Education",
      ],
      unread: [],
    });
  });

  it("reads A and B days, and nothing from a text with no days", () => {
    expect(
      read({
        cycle: AB,
        language: "en",
        lines: ["\tA\tB", "9:00\tMath\tScience"],
        subjects: STATES,
      }),
    ).toStrictEqual({ rows: ["09:00-09:50, 1 Mathematics, 2 Science"], unread: [] });

    expect(read({ lines: ["Matemática", "Português"] })).toBeNull();
  });

  it("keeps two subjects a class has at once, each in a row of its own", () => {
    const at = { day: 1, ends: "08:20", starts: "07:30" };

    const subjects = [
      { id: "english", meets: [at] },
      { id: "spanish", meets: [at, { ...at, day: 3 }] },
    ];

    const rows = toTimetable(subjects);

    expect(rows).toHaveLength(2);

    expect(toSubjectMeets({ rows, subjectIds: subjects.map(({ id }) => id) })).toStrictEqual(
      subjects.map(({ id, meets }) => ({ classSubjectId: id, meets })),
    );
  });
});
