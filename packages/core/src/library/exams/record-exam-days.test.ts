import { randomUUID } from "node:crypto";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { examBlueprintFixture, sourceFixture } from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { mockAdminSession, mockSession } from "../../_test-utils/mock-session";
import { getPlanExamDays } from "../../exams/_utils/plan-exam-days";
import { examEditionSchema } from "./blueprint-contract";
import { EMPTY_BLUEPRINT_CONTENT } from "./empty-blueprint-content";
import { getExamDaysLookupForAdmin } from "./exam-days-lookup-view";
import { findExamDaysLookup, recordExamDays } from "./record-exam-days";

const ORDER_2026 = [
  "Единое расписание проведения ЕГЭ в 2026 году",
  "4 июня 2026 года (четверг) – физика, литература",
].join("\n");

const ORDER_2027 = [
  "Единое расписание проведения ЕГЭ в 2027 году",
  "3 июня 2027 года (четверг) – физика, литература",
].join("\n");

const SOURCE = { title: "Расписание ЕГЭ", url: "https://obrnadzor.gov.ru/order.pdf" };

const DAY_2026 = {
  date: "2026-06-04",
  label: "Физика",
  passage: "ЕГЭ в 2026 году … 4 июня 2026 года (четверг) – физика, литература",
};

const DAY_2027 = {
  date: "2027-06-03",
  label: "Физика",
  passage: "3 июня 2027 года (четверг) – физика, литература",
};

function findingOn(status: "draft" | "lastSitting" | "official", day: typeof DAY_2026) {
  return { dates: [day], oneDatePerCandidate: false, source: SOURCE, status };
}

function edition(days: string[]) {
  return {
    ...EMPTY_BLUEPRINT_CONTENT.edition,
    annexHashes: {},
    dates: days.map((date) => ({
      citation: { passage: "", sourceId: "notice" },
      date,
      kind: "exam",
      label: "Физика",
      startTime: null,
    })),
    year: 2027,
  };
}

async function undatedExam({ examDay = "official", days = [] as string[], notice = true } = {}) {
  const source = notice
    ? await sourceFixture({ url: `https://obrnadzor.gov.ru/notices/${randomUUID()}.pdf` })
    : null;

  const [user, blueprint] = await Promise.all([
    userFixture(),
    examBlueprintFixture({
      edition: edition(days),
      language: "ru",
      name: "ЕГЭ",
      sourceId: source?.id ?? null,
    }),
  ]);

  await goalFixture({
    details: { examDay, examYear: 2027 },
    examBlueprintId: blueprint.id,
    kind: "exam",
    userId: user.id,
  });

  return blueprint;
}

function officialOrder(extractedText: string, host = "obrnadzor.gov.ru") {
  return sourceFixture({ extractedText, url: `https://${host}/orders/${randomUUID()}.pdf` });
}

async function readEdition(examBlueprintId: string) {
  const stored = foundRow(
    await db.query.examBlueprints.findFirst({ where: { id: examBlueprintId } }),
  );

  return { edition: examEditionSchema.parse(stored.edition), examDate: stored.examDate };
}

describe(findExamDaysLookup, () => {
  it("claims one lookup a week for an exam on the organizer's days that has none ahead", async () => {
    const blueprint = await undatedExam();

    await expect(findExamDaysLookup({ examBlueprintId: blueprint.id })).resolves.toStrictEqual({
      board: null,
      country: "BR",
      exam: "ЕГЭ",
      language: "ru",
      year: 2027,
    });

    await expect(findExamDaysLookup({ examBlueprintId: blueprint.id })).resolves.toBeNull();

    await expect(
      findExamDaysLookup({ examBlueprintId: blueprint.id, weekly: true }),
    ).resolves.toBeNull();
  });

  it("never looks up an exam with a day ahead, or one its learners book themselves", async () => {
    const [dated, booked] = await Promise.all([
      undatedExam({ days: ["2099-06-03"] }),
      undatedExam({ examDay: "booked" }),
    ]);

    await expect(findExamDaysLookup({ examBlueprintId: dated.id })).resolves.toBeNull();
    await expect(findExamDaysLookup({ examBlueprintId: booked.id })).resolves.toBeNull();
  });
});

async function passedExam() {
  const source = await sourceFixture({ url: `https://exame.gov.br/${randomUUID()}.pdf` });

  return examBlueprintFixture({
    edition: { ...edition(["2026-06-14"]), year: 2026 },
    examDate: new Date("2026-06-14T00:00:00.000Z"),
    language: "pt",
    name: `Exame ${randomUUID()}`,
    sourceId: source.id,
  });
}

describe("an exam whose notice's sitting passed", () => {
  const CALENDAR = [
    "Calendário previsto do Exame de Suficiência",
    "1ª edição: 14 de março de 2099",
    "2ª edição: 4 de julho de 2099",
  ].join("\n");

  const announced = {
    dates: [
      { date: "2099-03-14", label: "1ª edição", passage: "1ª edição: 14 de março de 2099" },
      { date: "2099-07-04", label: "2ª edição", passage: "2ª edição: 4 de julho de 2099" },
    ],
    oneDatePerCandidate: true,
    source: { title: "Calendário", url: "https://exame.gov.br/calendario" },
  };

  it("is looked up for its page before anyone studies for it, for whichever edition is next", async () => {
    const [withPage, without] = await Promise.all([passedExam(), passedExam()]);
    await courseFixture({ examBlueprintId: withPage.id, format: "exam", isPublished: true });

    await expect(findExamDaysLookup({ examBlueprintId: withPage.id })).resolves.toMatchObject({
      year: null,
    });

    await expect(findExamDaysLookup({ examBlueprintId: without.id })).resolves.toBeNull();
  });

  it.each(["draft", "official"] as const)(
    "keeps the next sittings a calendar lists as %s beside its own, and plans for the first",
    async (status) => {
      const [blueprint, calendar] = await Promise.all([
        passedExam(),
        officialOrder(CALENDAR, "exame.gov.br"),
      ]);

      await expect(
        recordExamDays({
          examBlueprintId: blueprint.id,
          finding: { ...announced, status },
          sourceId: calendar.id,
        }),
      ).resolves.toBe("basis");

      const stored = await readEdition(blueprint.id);

      expect(stored.examDate).toStrictEqual(blueprint.examDate);
      expect(stored.edition.dates.map((day) => day.date)).toStrictEqual(["2026-06-14"]);

      const { choices, days, estimated } = getPlanExamDays({
        blueprint: { edition: stored.edition, structure: blueprint.structure },
        details: {},
        goalDate: null,
        today: "2099-01-01",
      });

      expect(days.map((day) => day.date)).toStrictEqual(["2099-03-14"]);
      expect(choices).toStrictEqual(["2099-03-14", "2099-07-04"]);
      expect(estimated).toBe(true);
    },
  );
});

describe(recordExamDays, () => {
  it("keeps a provisional timetable open for lookup and offers only the confirmed sittings once published", async () => {
    const dates = ["2099-03-06", "2099-05-01", "2099-08-28"];

    const [blueprint, draft, mixed] = await Promise.all([
      undatedExam(),
      officialOrder(["Предварительное расписание", ...dates].join("\n")),
      officialOrder([dates[0], dates[1], "Предварительное расписание", dates[2]].join("\n")),
    ]);

    const examBlueprintId = blueprint.id;

    await db
      .update(tables.examBlueprints)
      .set({ edition: { ...edition([]), year: 2099 } })
      .where(eq(tables.examBlueprints.id, examBlueprintId));

    const finding = {
      dates: dates.map((date) => ({ date, label: "Физика", passage: date })),
      oneDatePerCandidate: true,
      source: SOURCE,
      status: "official" as const,
    };

    const plan = async () =>
      getPlanExamDays({
        blueprint: foundRow(
          await db.query.examBlueprints.findFirst({ where: { id: examBlueprintId } }),
        ),
        details: { examMonth: 8, examYear: 2099 },
        goalDate: null,
        today: "2099-01-01",
      });

    await expect(recordExamDays({ examBlueprintId, finding, sourceId: draft.id })).resolves.toBe(
      "basis",
    );

    await expect(readEdition(examBlueprintId)).resolves.toMatchObject({
      edition: { dates: [], expectedFrom: { found: "estimate" } },
      examDate: null,
    });

    await expect(plan()).resolves.toMatchObject({
      days: [{ date: "2099-08-28" }],
      estimated: true,
    });

    await expect(findExamDaysLookup({ examBlueprintId })).resolves.toMatchObject({ year: 2099 });

    await expect(recordExamDays({ examBlueprintId, finding, sourceId: mixed.id })).resolves.toBe(
      "days",
    );

    await expect(readEdition(examBlueprintId)).resolves.toMatchObject({
      edition: { expectedFrom: { found: "official" } },
      examDate: new Date("2099-05-01"),
    });

    await expect(plan()).resolves.toMatchObject({
      choices: dates.slice(0, 2),
      days: [],
      estimated: false,
    });
  });

  it("keeps last year's days as the basis, then the edition's own order as its days", async () => {
    const [blueprint, lastOrder, order] = await Promise.all([
      undatedExam(),
      officialOrder(ORDER_2026),
      officialOrder(ORDER_2027),
    ]);

    await expect(
      recordExamDays({
        examBlueprintId: blueprint.id,
        finding: findingOn("lastSitting", DAY_2026),
        sourceId: lastOrder.id,
      }),
    ).resolves.toBe("basis");

    const withBasis = await readEdition(blueprint.id);

    expect(withBasis.edition.expectedFrom?.dates.map((day) => day.date)).toStrictEqual([
      "2026-06-04",
    ]);

    expect(withBasis.edition.dates).toStrictEqual([]);

    await expect(
      recordExamDays({
        examBlueprintId: blueprint.id,
        finding: findingOn("official", DAY_2027),
        sourceId: order.id,
      }),
    ).resolves.toBe("days");

    const confirmed = await readEdition(blueprint.id);

    expect(confirmed.edition.dates).toMatchObject([
      { citation: { sourceId: order.id }, date: "2027-06-03", kind: "exam" },
    ]);

    expect(confirmed.edition.sourceIds).toContain(order.id);
    expect(confirmed.edition.annexHashes?.[order.id]).toBe(order.contentHash);

    await expect(
      recordExamDays({
        examBlueprintId: blueprint.id,
        finding: findingOn("official", DAY_2027),
        sourceId: order.id,
      }),
    ).resolves.toBe("days");

    expect(confirmed.edition.expectedFrom?.dates).toHaveLength(1);
    expect(confirmed.examDate).toStrictEqual(new Date("2027-06-03T00:00:00.000Z"));
  });

  it("keeps the days of the basis a draft replaces, so a plan set from them still reads as expected", async () => {
    const draftText = [
      "Проект приказа об утверждении единого расписания ЕГЭ в 2027 году",
      "10 июня 2027 года (четверг) – обществознание, физика",
    ].join("\n");

    const [blueprint, lastOrder, draft] = await Promise.all([
      undatedExam(),
      officialOrder(ORDER_2026),
      officialOrder(draftText),
    ]);

    await recordExamDays({
      examBlueprintId: blueprint.id,
      finding: findingOn("lastSitting", DAY_2026),
      sourceId: lastOrder.id,
    });

    const draftDay = {
      date: "2027-06-10",
      label: "Физика",
      passage: "Проект приказа … 10 июня 2027 года (четверг) – обществознание, физика",
    };

    await expect(
      recordExamDays({
        examBlueprintId: blueprint.id,
        finding: findingOn("draft", draftDay),
        sourceId: draft.id,
      }),
    ).resolves.toBe("basis");

    const { edition: stored } = await readEdition(blueprint.id);

    expect(stored.expectedFrom?.dates.map((day) => day.date)).toStrictEqual(["2027-06-10"]);
    expect(stored.expectedFrom?.earlier?.map((day) => day.date)).toStrictEqual(["2026-06-04"]);
  });

  it("records only the check when the document doesn't state the days or names last year's", async () => {
    const [blueprint, lastOrder] = await Promise.all([undatedExam(), officialOrder(ORDER_2026)]);

    const asThisYears = {
      date: "2027-06-04",
      label: "Физика",
      passage: "4 июня 2026 года (четверг) – физика, литература",
    };

    await expect(
      recordExamDays({
        examBlueprintId: blueprint.id,
        finding: findingOn("official", asThisYears),
        sourceId: lastOrder.id,
      }),
    ).resolves.toBeNull();

    const stored = await readEdition(blueprint.id);

    expect(stored.edition.dates).toStrictEqual([]);
    expect(stored.edition.expectedFrom).toMatchObject({ dates: [] });
    expect(stored.examDate).toBeNull();
  });

  it("never takes days from a page off the exam's own sites and any government's", async () => {
    const [blueprint, copied] = await Promise.all([
      undatedExam(),
      officialOrder(ORDER_2027, "news.example.ru"),
    ]);

    await expect(
      recordExamDays({
        examBlueprintId: blueprint.id,
        finding: findingOn("official", DAY_2027),
        sourceId: copied.id,
      }),
    ).resolves.toBeNull();

    await expect(readEdition(blueprint.id)).resolves.toMatchObject({ examDate: null });
  });
});

describe(getExamDaysLookupForAdmin, () => {
  it("says when Check now can look the days up again, then what the lookup found", async () => {
    const [admin, blueprint, order] = await Promise.all([
      userFixture({ role: "admin" }),
      undatedExam(),
      officialOrder(ORDER_2027),
    ]);

    mockAdminSession(admin.id);

    await expect(getExamDaysLookupForAdmin(blueprint.id)).resolves.toStrictEqual({
      checkedAt: null,
      days: [],
      found: null,
      next: { status: "ready" },
      started: null,
    });

    await findExamDaysLookup({ examBlueprintId: blueprint.id, weekly: true });

    const running = await getExamDaysLookupForAdmin(blueprint.id);

    expect(running?.next).toStrictEqual({ at: expect.any(Date), status: "waiting" });
    expect(running?.started).toStrictEqual({ at: expect.any(Date), stopped: false });

    await recordExamDays({
      examBlueprintId: blueprint.id,
      finding: findingOn("official", DAY_2027),
      sourceId: order.id,
    });

    await expect(getExamDaysLookupForAdmin(blueprint.id)).resolves.toMatchObject({
      checkedAt: expect.any(Date),
      days: ["2027-06-03"],
      found: "official",
      next: { reason: "dayAhead", status: "skipped" },
      started: null,
    });
  });

  it("names why Check now won't look the days up, and records a lookup that found nothing", async () => {
    const [admin, booked, unchecked, undated] = await Promise.all([
      userFixture({ role: "admin" }),
      undatedExam({ examDay: "booked" }),
      undatedExam({ notice: false }),
      undatedExam(),
    ]);

    mockAdminSession(admin.id);

    await expect(getExamDaysLookupForAdmin(booked.id)).resolves.toMatchObject({
      next: { reason: "noOrganizerDays", status: "skipped" },
    });

    await expect(getExamDaysLookupForAdmin(unchecked.id)).resolves.toMatchObject({
      next: { reason: "noNotice", status: "skipped" },
    });

    await recordExamDays({
      examBlueprintId: undated.id,
      finding: { dates: [], source: null, status: "unknown" },
      sourceId: null,
    });

    await expect(getExamDaysLookupForAdmin(undated.id)).resolves.toMatchObject({
      found: "nothing",
      next: { status: "ready" },
    });
  });

  it("shows nothing to a learner", async () => {
    const [user, blueprint] = await Promise.all([userFixture(), undatedExam()]);

    mockSession(user.id);

    await expect(getExamDaysLookupForAdmin(blueprint.id)).resolves.toBeNull();
  });
});
