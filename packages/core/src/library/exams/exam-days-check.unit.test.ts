import { type ExamDaysFinding } from "@zoonk/ai/tasks/research/find-exam-days";
import { describe, expect, it } from "vitest";
import { type ExamDate, type ExamEdition } from "./blueprint-contract";
import { isNewerBasis, quotesExamDay, toStatedExamDays } from "./exam-days-check";
import { isOfficialHost } from "./exam-days-host";

const NOW = new Date("2026-12-08T10:00:00.000Z");

const ORDER_2026 = [
  "Приказ об утверждении единого расписания и продолжительности проведения ЕГЭ в 2026 году",
  "Основной период",
  "4 июня 2026 года (четверг) – физика, литература",
].join("\n");

const ORDER_2027 = [
  "Приказ об утверждении единого расписания и продолжительности проведения ЕГЭ в 2027 году",
  "Основной период",
  "3 июня 2027 года (четверг) – физика, литература",
].join("\n");

const EDITION: ExamEdition = {
  check: null,
  citations: [],
  dates: [],
  noticeUrl: null,
  questionCount: null,
  sourceHash: null,
  timeZone: null,
  year: 2027,
};

function found(
  status: "draft" | "lastSitting" | "official",
  day: { date: string; passage: string },
): Exclude<ExamDaysFinding, { status: "unknown" }> {
  return {
    dates: [{ ...day, label: "Физика" }],
    oneDatePerCandidate: false,
    source: { title: "Расписание ЕГЭ", url: "https://fipi.ru/ege/order.pdf" },
    status,
  };
}

function stated(
  finding: Exclude<ExamDaysFinding, { status: "unknown" }>,
  text: string | null,
  language = "ru",
) {
  return toStatedExamDays({
    edition: EDITION,
    finding,
    language,
    now: NOW,
    sourceId: "order",
    text,
  });
}

describe(toStatedExamDays, () => {
  it("keeps confirmed sittings on both sides of a provisional list, even for date-only quotes", () => {
    const heading = "Anticipated SAT Weekend 2027-28 Test Dates";

    const text = [
      "SAT Weekend October 2026–June 2027 Test Dates",
      "| June 5, 2027 | May 21, 2027 |",
      heading,
      "Fall 2027",
      "- August 28, 2027",
      "- September 18, 2027",
      "Confirmed test dates - Phase 2",
      "October 9, 2027 (tentative)",
      "December 4, 2027",
    ].join("\n");

    const finding = {
      ...found("official", { date: "2027-06-05", passage: "June 5, 2027" }),
      dates: [
        { date: "2027-06-05", passage: "June 5, 2027" },
        { date: "2027-08-28", passage: `${heading} … August 28, 2027` },
        { date: "2027-09-18", passage: "September 18, 2027" },
        { date: "2027-10-09", passage: "October 9, 2027" },
        { date: "2027-12-04", passage: "December 4, 2027" },
      ].map((day) => ({ ...day, label: "SAT" })),
      oneDatePerCandidate: true,
    };

    expect(stated(finding, text, "en")).toMatchObject({
      days: [{ date: "2027-06-05" }, { date: "2027-12-04" }],
      oneDatePerCandidate: true,
      status: "official",
    });
  });

  it.each([
    ["pt", "Datas previstas"],
    ["es", "Fechas provisionales"],
    ["fr", "Calendrier prévisionnel"],
    ["de", "Voraussichtliche Prüfungstermine"],
    ["ru", "Предварительное расписание\nОсновной период"],
    ["en", "1. Draft timetable"],
    ["en", "Provisional timetable - Phase 1"],
    ["en", "Provisional schedule (revised March 5, 2027)"],
  ])("uses the %s heading '%s' only to estimate", (language, heading) => {
    const day = { date: "2027-06-10", passage: "2027-06-10" };
    const text = [heading, "| 2027-06-01 |", "| 2027-06-10 |"].join("\n");

    expect(stated(found("official", day), text, language)).toMatchObject({ status: "draft" });
  });

  it("keeps last year's sitting, quoted with the heading that names its year, as a basis", () => {
    const day = {
      date: "2026-06-04",
      passage: "ЕГЭ в 2026 году … 4 июня 2026 года (четверг) – физика, литература",
    };

    expect(stated(found("lastSitting", day), ORDER_2026)).toStrictEqual({
      days: [
        {
          citation: { passage: day.passage, sourceId: "order" },
          date: "2026-06-04",
          kind: "exam",
          label: "Физика",
          startTime: null,
        },
      ],
      oneDatePerCandidate: false,
      status: "lastSitting",
    });
  });

  it("takes the edition's own order as its days", () => {
    const day = { date: "2027-06-03", passage: "3 июня 2027 года (четверг) – физика, литература" };

    expect(stated(found("official", day), ORDER_2027)).toMatchObject({
      days: [{ date: "2027-06-03" }],
      status: "official",
    });
  });

  it("never takes last year's order as this edition's days", () => {
    const day = { date: "2026-06-04", passage: "4 июня 2026 года (четверг) – физика, литература" };

    expect(stated(found("official", day), ORDER_2026)).toBeNull();

    const moved = {
      date: "2027-06-04",
      passage: "4 июня 2026 года (четверг) – физика, литература",
    };

    expect(stated(found("official", moved), ORDER_2026)).toBeNull();
  });

  it("refuses a real line given another day, or a heading quoted after its line", () => {
    const otherDay = {
      date: "2027-06-10",
      passage: "3 июня 2027 года (четверг) – физика, литература",
    };

    expect(stated(found("official", otherDay), ORDER_2027)).toBeNull();

    const backwards = {
      date: "2026-06-04",
      passage: "4 июня 2026 года (четверг) – физика, литература … ЕГЭ в 2026 году",
    };

    expect(stated(found("lastSitting", backwards), ORDER_2026)).toBeNull();
  });

  it("refuses days the document doesn't state word for word", () => {
    const invented = { date: "2027-06-03", passage: "3 июня 2027 года (четверг) – физика" };

    expect(stated(found("official", invented), ORDER_2026)).toBeNull();
  });

  it("refuses a document it couldn't read", () => {
    const day = { date: "2027-06-03", passage: "3 июня 2027 года (четверг) – физика, литература" };

    expect(stated(found("official", day), null)).toBeNull();
    expect(stated(found("official", day), "")).toBeNull();
  });

  it("refuses a quote that names no year, which could be any edition's", () => {
    const text = "Основной период\n3 июня (четверг) – физика, литература";
    const day = { date: "2027-06-03", passage: "3 июня (четверг) – физика, литература" };

    expect(stated(found("draft", day), text)).toBeNull();
  });

  it("refuses an official day already past and a last sitting still ahead", () => {
    const past = { date: "2026-06-04", passage: "4 июня 2026 года (четверг) – физика, литература" };
    const pastEdition = { ...EDITION, year: 2026 };

    expect(
      toStatedExamDays({
        edition: pastEdition,
        finding: found("official", past),
        language: "ru",
        now: NOW,
        sourceId: "order",
        text: ORDER_2026,
      }),
    ).toBeNull();

    const ahead = {
      date: "2027-06-03",
      passage: "3 июня 2027 года (четверг) – физика, литература",
    };

    expect(stated(found("lastSitting", ahead), ORDER_2027)).toBeNull();
  });
});

function basis(date: string): ExamDate {
  return {
    citation: { passage: "", sourceId: "order" },
    date,
    kind: "exam",
    label: "",
    startTime: null,
  };
}

describe("what a looked-up day must prove", () => {
  const DRAFT_2027 = [
    "Проект приказа об утверждении единого расписания ЕГЭ в 2027 году",
    "10 июня 2027 года (четверг) – обществознание, физика",
  ].join("\n");

  it("keeps a draft as a draft, whatever the finding calls it", () => {
    const day = {
      date: "2027-06-10",
      passage: "Проект приказа … 10 июня 2027 года (четверг) – обществознание, физика",
    };

    expect(stated(found("official", day), DRAFT_2027)).toMatchObject({ status: "draft" });
  });

  it("refuses a day in another month than its line, and a day no calendar has", () => {
    const july = {
      date: "2027-07-10",
      passage: "10 июня 2027 года (четверг) – обществознание, физика",
    };

    expect(stated(found("draft", july), DRAFT_2027)).toBeNull();

    const text = "Расписание 2027 года\n30 января 2027 года – физика";

    const february = {
      date: "2027-02-30",
      passage: "Расписание 2027 года … 30 января 2027 года – физика",
    };

    expect(stated(found("draft", february), text)).toBeNull();
  });

  it("reads a month written as a number, as Japanese and Korean timetables write it, never inside another", () => {
    const japanese = "2027年度 実施日程\n2027年6月10日（木） 物理";
    const korean = "2027학년도 시행 일정\n2027년 6월 10일(목) 물리";

    const june = (passage: string) => found("official", { date: "2027-06-10", passage });

    expect(stated(june("2027年6月10日（木） 物理"), japanese, "ja")).toMatchObject({
      days: [{ date: "2027-06-10" }],
      status: "official",
    });

    expect(stated(june("2027년 6월 10일(목) 물리"), korean, "ko")).toMatchObject({
      days: [{ date: "2027-06-10" }],
      status: "official",
    });

    const december = "2027年度 実施日程\n2027年12月10日（金） 物理";
    const february = { date: "2027-02-10", passage: "2027年12月10日（金） 物理" };

    expect(stated(found("official", february), december, "ja")).toBeNull();
  });

  it("takes a day and its month only from one stated date, never from two cells of a row", () => {
    const row = "SAT 2027\nMarch 6, 2027 | February 19, 2027 | February 23, 2027";

    const madeUp = found("official", {
      date: "2027-03-19",
      passage: "March 6, 2027 | February 19, 2027 | February 23, 2027",
    });

    expect(stated(madeUp, row, "en")).toBeNull();

    const real = found("official", {
      date: "2027-03-06",
      passage: "March 6, 2027 | February 19, 2027 | February 23, 2027",
    });

    expect(stated(real, row, "en")).toMatchObject({ days: [{ date: "2027-03-06" }] });
  });

  it("takes a table row quoted with spaces between its cells, never a date made across them", () => {
    const table = [
      "| Etapa                | Data              |",
      "| -------------------- | ----------------- |",
      "| Aplicação            | 8/11 e 15/11/2026 |",
    ].join("\n");

    const row = found("lastSitting", {
      date: "2026-11-15",
      passage: "Aplicação 8/11 e 15/11/2026",
    });

    expect(stated(row, table, "pt")).toMatchObject({ days: [{ date: "2026-11-15" }] });

    const madeUp = found("official", {
      date: "2027-03-19",
      passage: "March 6, 2027 February 19, 2027 February 23, 2027",
    });

    expect(
      stated(madeUp, "| March 6, 2027 | February 19, 2027 | February 23, 2027 |", "en"),
    ).toBeNull();
  });

  it("never makes a date from two cells, even when the quote drops the cell marks", () => {
    const table = "Physics 2027\n| 6 March | 19 February |";

    const madeUp = found("official", {
      date: "2027-03-19",
      passage: "Physics 2027 … 6 March 19 February",
    });

    expect(stated(madeUp, table, "en")).toBeNull();

    const real = found("official", {
      date: "2027-03-06",
      passage: "Physics 2027 … 6 March 19 February",
    });

    expect(stated(real, table, "en")).toMatchObject({ days: [{ date: "2027-03-06" }] });
  });

  it("takes a quote that ends with a period where the document's sentence goes on", () => {
    const text =
      "Опубликованы проекты расписания ЕГЭ, ОГЭ и ГВЭ на 2027 год\n10 июня участники ЕГЭ смогут сдать экзамены по обществознанию и физике, 15 июня – по химии.";

    const day = found("draft", {
      date: "2027-06-10",
      passage:
        "Опубликованы проекты расписания ЕГЭ, ОГЭ и ГВЭ на 2027 год … 10 июня участники ЕГЭ смогут сдать экзамены по обществознанию и физике.",
    });

    expect(stated(day, text)).toMatchObject({ days: [{ date: "2027-06-10" }], status: "draft" });
  });

  it("takes a quoted sentence however many lines a PDF wraps it across", () => {
    const text = [
      "Timetable 2027",
      "The main examination in physics",
      "will take place on June 10, 2027",
      "at all examination centers",
      "in the country.",
    ].join("\n");

    const wrapped = found("official", {
      date: "2027-06-10",
      passage:
        "Timetable 2027 … The main examination in physics will take place on June 10, 2027 at all examination centers in the country.",
    });

    expect(stated(wrapped, text, "en")).toMatchObject({ days: [{ date: "2027-06-10" }] });
  });

  it("passes over a run of blank lines between a heading and its line", () => {
    const blank = Array.from({ length: 50_000 }, () => "");
    const text = ["Timetable 2027", ...blank, "June 10, 2027"].join("\n");

    const day = found("official", {
      date: "2027-06-10",
      passage: "Timetable 2027 … June 10, 2027",
    });

    expect(stated(day, text, "en")).toMatchObject({ days: [{ date: "2027-06-10" }] });
  });

  it("takes a month a PDF hyphenates across two lines", () => {
    const text = "Timetable 2027\nPhysics: Ju-\nne 10, 2027";

    const day = found("official", {
      date: "2027-06-10",
      passage: "Timetable 2027 … Physics: June 10, 2027",
    });

    expect(stated(day, text, "en")).toMatchObject({ days: [{ date: "2027-06-10" }] });
  });

  it("never borrows the date of the row above the quoted one", () => {
    const table = "Timetable 2027\n| Chemistry | 19 March |\n| Physics | 6 March | 19 February |";

    const borrowed = found("official", {
      date: "2027-03-19",
      passage: "Timetable 2027 … Physics 6 March 19 February",
    });

    expect(stated(borrowed, table, "en")).toBeNull();
  });

  it("refuses a heading the document doesn't hold, which could hide a draft", () => {
    const text = "Draft timetable for physics\nExam date: June 10, 2027";

    const renamed = found("official", {
      date: "2027-06-10",
      passage: "Final timetable for physics … Exam date: June 10, 2027",
    });

    expect(stated(renamed, text, "en")).toBeNull();
  });

  it("never borrows a heading's year for a date that writes its own", () => {
    const text = "August 2026–June 2027 Test Dates\nAugust 22, 2026\nJune 5, 2027";

    const borrowed = found("official", {
      date: "2027-08-22",
      passage: "August 2026–June 2027 Test Dates … August 22, 2026",
    });

    const own = found("official", {
      date: "2027-06-05",
      passage: "August 2026–June 2027 Test Dates … June 5, 2027",
    });

    expect(stated(borrowed, text, "en")).toBeNull();
    expect(stated(own, text, "en")).toMatchObject({ days: [{ date: "2027-06-05" }] });
  });

  it("reads a dotted date with an unpadded month, and each day of a range", () => {
    const german = "Prüfungstermine 2027\nPrüfung am 10.6.2027";
    const day = found("official", { date: "2027-06-10", passage: "Prüfung am 10.6.2027" });

    expect(stated(day, german, "de")).toMatchObject({ days: [{ date: "2027-06-10" }] });

    const range = "Расписание 2027 года\n10–11 июня 2027 года – физика";
    const first = { date: "2027-06-10", passage: "10–11 июня 2027 года – физика" };

    expect(stated(found("official", first), range)).toMatchObject({
      days: [{ date: "2027-06-10" }],
    });

    const english = "SAT 2027\nJune 10 and 11, 2027";
    const second = found("official", { date: "2027-06-11", passage: "June 10 and 11, 2027" });

    expect(stated(second, english, "en")).toMatchObject({ days: [{ date: "2027-06-11" }] });

    const hyphens = "Prüfungstermine 2027\nPrüfung am 10-06-2027";
    const june = found("official", { date: "2027-06-10", passage: "Prüfung am 10-06-2027" });
    const october = found("official", { date: "2027-10-06", passage: "Prüfung am 10-06-2027" });

    expect(stated(june, hyphens, "de")).toMatchObject({ days: [{ date: "2027-06-10" }] });
    expect(stated(october, hyphens, "de")).toBeNull();

    const iso = "Calendar 2027\nExam: 2027-06-10";
    const isoDay = found("official", { date: "2027-06-10", passage: "Exam: 2027-06-10" });
    const isoSwapped = found("official", { date: "2027-10-06", passage: "Exam: 2027-06-10" });

    expect(stated(isoDay, iso, "en")).toMatchObject({ days: [{ date: "2027-06-10" }] });
    expect(stated(isoSwapped, iso, "en")).toBeNull();

    const slashed = "Prüfungstermine 2027\nPrüfung am 10/06/2027";
    const slashedJune = found("official", { date: "2027-06-10", passage: "Prüfung am 10/06/2027" });

    const slashedOctober = found("official", {
      date: "2027-10-06",
      passage: "Prüfung am 10/06/2027",
    });

    expect(stated(slashedJune, slashed, "de")).toMatchObject({ days: [{ date: "2027-06-10" }] });
    expect(stated(slashedOctober, slashed, "de")).toBeNull();

    const american = "Test dates 2027\nTest on 6/10/2027";
    const americanJune = found("official", { date: "2027-06-10", passage: "Test on 6/10/2027" });
    const americanOctober = found("official", { date: "2027-10-06", passage: "Test on 6/10/2027" });

    expect(stated(americanJune, american, "en")).toMatchObject({ days: [{ date: "2027-06-10" }] });
    expect(stated(americanOctober, american, "en")).toBeNull();

    const listed = "Prüfungstermine 2027\n10 und 11 Juni 2027";
    const firstListed = found("official", { date: "2027-06-10", passage: "10 und 11 Juni 2027" });

    expect(stated(firstListed, listed, "de")).toMatchObject({ days: [{ date: "2027-06-10" }] });
  });

  it("keeps an order's sittings still ahead when one already passed", () => {
    const sat = [
      "SAT 2026-27 test dates",
      "December 5, 2026 – SAT",
      "March 6, 2027 – SAT",
      "May 1, 2027 – SAT",
    ].join("\n");

    const finding: Exclude<ExamDaysFinding, { status: "unknown" }> = {
      dates: [
        {
          date: "2026-12-05",
          label: "SAT",
          passage: "SAT 2026-27 test dates … December 5, 2026 – SAT",
        },
        {
          date: "2027-03-06",
          label: "SAT",
          passage: "SAT 2026-27 test dates … March 6, 2027 – SAT",
        },
        { date: "2027-05-01", label: "SAT", passage: "SAT 2026-27 test dates … May 1, 2027 – SAT" },
      ],
      oneDatePerCandidate: false,
      source: { title: "SAT dates", url: "https://satsuite.collegeboard.org/sat/dates" },
      status: "official",
    };

    const result = toStatedExamDays({
      edition: { ...EDITION, year: null },
      finding,
      language: "en",
      now: NOW,
      sourceId: "dates",
      text: sat,
    });

    expect(result?.days.map((day) => day.date)).toStrictEqual(["2027-03-06", "2027-05-01"]);
  });
});

describe(quotesExamDay, () => {
  it("refuses a day a timetable row doesn't state, though the row names its year", () => {
    const passage = "March 6, 2027 | February 19, 2027 | February 23, 2027";

    expect(quotesExamDay({ date: "2027-03-19", language: "en", passage })).toBe(false);
    expect(quotesExamDay({ date: "2027-03-06", language: "en", passage })).toBe(true);
  });
});

describe(isNewerBasis, () => {
  it("moves only to a later year's days, so a run that misses a draft can't undo it", () => {
    expect(isNewerBasis({ next: [basis("2026-06-04")], stored: [] })).toBe(true);
    expect(isNewerBasis({ next: [basis("2027-06-08")], stored: [basis("2026-06-04")] })).toBe(true);

    expect(isNewerBasis({ next: [basis("2026-06-11")], stored: [basis("2026-06-04")] })).toBe(
      false,
    );

    expect(isNewerBasis({ next: [basis("2026-06-04")], stored: [basis("2027-06-08")] })).toBe(
      false,
    );

    expect(isNewerBasis({ next: [], stored: [basis("2026-06-04")] })).toBe(false);
  });
});

describe(isOfficialHost, () => {
  it("takes a timetable from the exam's own sites or a government's, never a copy elsewhere", () => {
    const knownUrls = ["https://doc.fipi.ru/ege/2027/fi_11_2027.zip", null];

    expect(isOfficialHost({ knownUrls, url: "https://regulation.gov.ru/projects/172223" })).toBe(
      true,
    );

    expect(isOfficialHost({ knownUrls, url: "https://fipi.ru/ege/raspisanie" })).toBe(true);
    expect(isOfficialHost({ knownUrls, url: "https://www.gob.mx/sep/calendario" })).toBe(true);

    expect(isOfficialHost({ knownUrls, url: "https://4ege.ru/novosti-ege/81416.html" })).toBe(
      false,
    );

    expect(isOfficialHost({ knownUrls, url: "https://go.com/schedule" })).toBe(false);

    expect(
      isOfficialHost({
        knownUrls: ["https://ceneval.edu.mx/examenes-ingreso-exani_ii/"],
        url: "https://www.ceneval.edu.mx/calendario.pdf",
      }),
    ).toBe(true);

    expect(
      isOfficialHost({ knownUrls: ["https://other.edu.mx/"], url: "https://ceneval.edu.mx/x" }),
    ).toBe(false);
  });
});
