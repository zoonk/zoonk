import { type ExamDaysFinding } from "@zoonk/ai/tasks/research/find-exam-days";
import { describe, expect, it } from "vitest";
import { type ExamDate, type ExamEdition } from "./blueprint-contract";
import { isNewerBasis, isOfficialHost, toStatedExamDays } from "./exam-days-check";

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
    source: { title: "Расписание ЕГЭ", url: "https://fipi.ru/ege/order.pdf" },
    status,
  };
}

function stated(finding: Exclude<ExamDaysFinding, { status: "unknown" }>, text: string | null) {
  return toStatedExamDays({ edition: EDITION, finding, now: NOW, sourceId: "order", text });
}

describe(toStatedExamDays, () => {
  it("keeps last year's sitting, quoted with the heading that names its year, as a basis", () => {
    const day = {
      date: "2026-06-04",
      passage: "ЕГЭ в 2026 году … 4 июня 2026 года (четверг) – физика, литература",
    };

    expect(stated(found("lastSitting", day), ORDER_2026)).toStrictEqual([
      {
        citation: { passage: day.passage, sourceId: "order" },
        date: "2026-06-04",
        kind: "exam",
        label: "Физика",
        startTime: null,
      },
    ]);
  });

  it("takes the edition's own order as its days", () => {
    const day = { date: "2027-06-03", passage: "3 июня 2027 года (четверг) – физика, литература" };

    expect(stated(found("official", day), ORDER_2027)).toHaveLength(1);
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
