import { randomUUID } from "node:crypto";
import { findExamDate } from "@zoonk/ai/tasks/goals/find-exam-date";
import { type UnderstoodGoal } from "@zoonk/ai/tasks/goals/understand-goal";
import { decideExamIdentity } from "@zoonk/ai/tasks/research/exam-identity-decision";
import { db, tables } from "@zoonk/db";
import { examBlueprintFixture, sourceFixture } from "@zoonk/testing/fixtures/sources";
import { taskResult } from "@zoonk/testing/task-result";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { EMPTY_BLUEPRINT_CONTENT } from "../../../library/exams/empty-blueprint-content";
import { buildExamIdentityKey } from "../../../library/exams/exam-identity";
import {
  type ExamLookup,
  type StoredExam,
  type StoredExamSearch,
  decideStoredExam,
  listExamLookups,
  searchExamDates,
  searchStoredExam,
  searchStoredJob,
  toExamFacts,
} from "./exam-facts";
import { readStoredExam } from "./worded-exam";

const TODAY = "2026-09-28";
const NOTICE_URL = "https://cdn.cebraspe.org.br/concursos/camara_25/edital.pdf";

type Finding = Awaited<ReturnType<typeof findExamDate>>["data"];

function lookupAnswers(data: Finding) {
  vi.mocked(findExamDate).mockResolvedValue(taskResult(data));
}

function lookupFor(
  goal: Partial<UnderstoodGoal> & { examName: string },
  language = "en",
): ExamLookup {
  const [lookup] = listExamLookups({
    language,
    today: TODAY,
    understanding: {
      goals: [
        {
          countryDependent: false,
          kind: "exam",
          subject: goal.examName,
          subjectIsDiscipline: false,
          title: goal.examName,
          ...goal,
        },
      ],
      route: "goals",
    },
    words: `pass the ${goal.examName}`,
  });

  if (!lookup) {
    throw new Error("Expected an exam lookup");
  }

  return lookup;
}

/** As if the model took the first candidate for the learner's. */
function takeFirst({ candidates, id }: StoredExamSearch): string | null {
  return id ?? candidates[0]?.id ?? null;
}

async function findStoredExam(lookup: ExamLookup): Promise<StoredExam | null> {
  const examId = takeFirst(await searchStoredExam(lookup));
  const blueprintId = examId && takeFirst(await searchStoredJob({ examId, lookup }));
  return blueprintId ? readStoredExam({ blueprintId, lookup }) : null;
}

function placed(country: string) {
  return { contentCountry: country, countryDependent: true };
}

function searchFor(lookup: ExamLookup, stored: StoredExam | null) {
  return searchExamDates({ lookup, stored, userId: randomUUID() });
}

async function storedExam({
  days,
  language = "en",
  name = `Test Exam ${randomUUID()}`,
  role = null,
  year,
}: {
  days: string[];
  language?: string;
  name?: string;
  role?: string | null;
  year: number;
}) {
  const source = await sourceFixture({ title: "Official notice" });
  const citation = { passage: "The exam takes place on", sourceId: source.id };

  const blueprint = await examBlueprintFixture({
    edition: {
      ...EMPTY_BLUEPRINT_CONTENT.edition,
      dates: [
        {
          citation,
          date: `${year}-05-20`,
          kind: "registrationEnd",
          label: "Registration ends",
          startTime: null,
        },
        ...days.map((date, index) => ({
          citation,
          date,
          kind: "exam" as const,
          label: `Day ${index + 1}`,
          startTime: null,
        })),
      ],
      year,
    },
    identityKey: buildExamIdentityKey({ country: "BR", name, ownerId: null }),
    language,
    name,
    role,
  });

  return { blueprint, examName: name, source };
}

describe(listExamLookups, () => {
  it("looks for a certificate's notice in the learner's language, then in the one it tests", () => {
    expect(lookupFor({ examName: "DELE B2", targetLanguage: "es" }, "pt")).toMatchObject({
      language: "pt",
      noticeLanguages: ["pt", "es"],
    });

    expect(lookupFor({ examName: "IELTS", targetLanguage: "en" }).noticeLanguages).toStrictEqual([
      "en",
    ]);
  });

  it("waits to know whose exam it is", () => {
    const licence = { countryDependent: true, examName: "Private pilot licence" };

    expect(
      listExamLookups({
        language: "en",
        today: TODAY,
        understanding: {
          goals: [
            {
              kind: "exam",
              subject: licence.examName,
              subjectIsDiscipline: false,
              title: licence.examName,
              ...licence,
            },
          ],
          route: "goals",
        },
        words: `pass the ${licence.examName}`,
      }),
    ).toStrictEqual([null]);

    expect(lookupFor({ ...licence, contentCountry: "CA" }).exam.country).toBe("CA");
  });

  it("finds a selection before its job is known, and no day, which each job has its own", () => {
    const bank = { examName: "Banco Central", examTarget: "position" as const };

    expect(lookupFor(bank)).toMatchObject({ asksJob: true, lookUpDate: false });

    expect(lookupFor({ ...bank, targetPosition: "Officer" })).toMatchObject({
      asksJob: false,
      exam: { role: "Officer" },
      lookUpDate: true,
    });
  });

  it("has nothing to look up for goals that name no exam", () => {
    expect(
      listExamLookups({
        language: "en",
        today: TODAY,
        understanding: {
          goals: [
            {
              countryDependent: false,
              kind: "learn",
              subject: "Welding",
              subjectIsDiscipline: true,
              title: "Weld",
            },
            {
              countryDependent: false,
              examName: "IELTS",
              kind: "exam",
              subject: "English",
              subjectIsDiscipline: false,
              title: "Pass the IELTS",
            },
          ],
          route: "goals",
        },
        words: "weld and pass the IELTS",
      }).map((lookup) => lookup?.exam.examName ?? null),
    ).toStrictEqual([null, "IELTS"]);

    expect(
      listExamLookups({
        language: "en",
        today: TODAY,
        understanding: { route: "unsafe" },
        words: "anything",
      }),
    ).toStrictEqual([]);
  });
});

describe(searchStoredExam, () => {
  it("gives the notice's days still ahead, with their source, for the year it's for", async () => {
    const { blueprint, examName, source } = await storedExam({
      days: ["2026-03-01", "2026-11-08", "2026-11-15"],
      year: 2026,
    });

    const officialSource = { title: "Official notice", url: source.url };

    const expected = {
      blueprintId: blueprint.id,
      dates: [
        {
          date: "2026-11-08",
          estimated: false,
          label: "Day 2",
          registrationClosed: true,
          sitting: 1,
          source: officialSource,
        },
        {
          date: "2026-11-15",
          estimated: false,
          label: "Day 3",
          registrationClosed: true,
          sitting: 1,
          source: officialSource,
        },
      ],
      pastYear: false,
    };

    const [named, unnamed] = await Promise.all([
      findStoredExam(lookupFor({ examName, examYear: 2026 })),
      findStoredExam(lookupFor({ examName })),
    ]);

    expect(named).toStrictEqual(expected);
    expect(unnamed).toStrictEqual(expected);
  });

  it("finds an ordinary exam across document languages and reads the local date and source", async () => {
    const { blueprint, examName } = await storedExam({
      days: ["2027-06-01"],
      language: "ru",
      year: 2027,
    });

    await db
      .insert(tables.examBlueprintWords)
      .values({
        examBlueprintId: blueprint.id,
        language: "en",
        words: {
          "Day 1": "Main sitting",
          "Official notice": "Official schedule",
          [examName]: `National exam ${blueprint.id}`,
        },
      });

    const english = lookupFor({ examName: `National exam ${blueprint.id}`, ...placed("BR") });

    await expect(findStoredExam(english)).resolves.toMatchObject({ blueprintId: blueprint.id });

    const lookup = lookupFor({ examName, ...placed("BR") });

    await expect(findStoredExam(lookup)).resolves.toMatchObject({
      blueprintId: blueprint.id,
      dates: [
        { date: "2027-06-01", label: "Main sitting", source: { title: "Official schedule" } },
      ],
    });
  });

  it.each(["pt", "pt-BR"])(
    "finds one notice per exam, the learner's language's when it's stored in it (%s)",
    async (language) => {
      const name = `ENEM${randomUUID().replaceAll("-", "")}`;
      const { blueprint: english } = await storedExam({ days: ["2027-11-14"], name, year: 2027 });

      const { blueprint: portuguese } = await storedExam({
        days: ["2027-11-14"],
        language: "pt",
        name,
        year: 2027,
      });

      expect(english.examId).toBe(portuguese.examId);

      await expect(
        findStoredExam(lookupFor({ examName: name, ...placed("BR") }, language)),
      ).resolves.toMatchObject({ blueprintId: portuguese.id });
    },
  );

  it("finds only the notice of the country the learner gave for their exam", async () => {
    const { blueprint, examName } = await storedExam({ days: ["2026-11-14"], year: 2026 });

    const [elsewhere, theirs] = await Promise.all([
      searchStoredExam(lookupFor({ examName, ...placed("PT") })),
      searchStoredExam(lookupFor({ examName, ...placed("BR") })),
    ]);

    expect(elsewhere.id).toBeNull();
    expect(elsewhere.candidates.map(({ id }) => id)).not.toContain(blueprint.examId);
    expect(theirs.id).toBe(blueprint.examId);
  });

  it("finds a language certificate's notice in the language it tests", async () => {
    const { blueprint, examName } = await storedExam({
      days: ["2026-11-14", "2027-04-02"],
      language: "es",
      year: 2026,
    });

    const stored = await findStoredExam(lookupFor({ examName, targetLanguage: "es" }, "pt"));

    expect(stored?.blueprintId).toBe(blueprint.id);
    expect(stored?.dates.map((day) => day.date)).toStrictEqual(["2026-11-14", "2027-04-02"]);
  });

  it("estimates the next edition when every stored day has passed", async () => {
    const { blueprint, examName } = await storedExam({
      days: ["2025-11-09", "2025-11-16"],
      year: 2025,
    });

    await expect(findStoredExam(lookupFor({ examName }))).resolves.toStrictEqual({
      blueprintId: blueprint.id,
      dates: [
        {
          date: "2026-11-08",
          estimated: true,
          label: "Day 1",
          registrationClosed: false,
          sitting: 0,
          source: null,
        },
        {
          date: "2026-11-15",
          estimated: true,
          label: "Day 2",
          registrationClosed: false,
          sitting: 0,
          source: null,
        },
      ],
      pastYear: false,
    });
  });

  it("estimates the days in the month the learner named, over the notice's usual month", async () => {
    const { examName } = await storedExam({ days: ["2025-07-27"], year: 2025 });

    const stored = await findStoredExam(lookupFor({ examMonth: 3, examName, examYear: 2027 }));

    expect(stored?.dates).toStrictEqual([
      {
        date: "2027-03-28",
        estimated: true,
        label: "Day 1",
        registrationClosed: false,
        sitting: 0,
        source: null,
      },
    ]);
  });

  it("takes the next sitting for a year whose exam is already over", async () => {
    const { blueprint, examName } = await storedExam({ days: ["2026-11-08"], year: 2026 });

    await expect(findStoredExam(lookupFor({ examName, examYear: 2025 }))).resolves.toMatchObject({
      blueprintId: blueprint.id,
      dates: [{ date: "2026-11-08", estimated: false }],
      pastYear: true,
    });
  });
});

async function storedTownExam() {
  const town = randomUUID().slice(0, 8);

  const { blueprint } = await storedExam({
    days: ["2027-01-17"],
    language: "pt",
    name: `Concurso Câmara Municipal ${town}`,
    role: "Analista Legislativo - Registro e Redação",
    year: 2027,
  });

  const lookup = lookupFor(
    {
      examName: `Concurso da Câmara Municipal ${town}`,
      examYear: 2027,
      institution: `Câmara Municipal ${town}`,
      targetPosition: "registro/redação",
    },
    "pt",
  );

  return { blueprint, lookup };
}

describe("deciding which stored exam the learner means", () => {
  it("compares the exam by its name alone, then the learner's job with each of the exam's", async () => {
    const { blueprint, lookup } = await storedTownExam();
    const exams = await searchStoredExam(lookup);

    expect(exams.candidates).toContainEqual({
      board: null,
      country: "BR",
      id: blueprint.examId,
      name: blueprint.name,
      role: null,
    });

    expect(exams.request).toMatchObject({ country: null, role: null });

    const { candidates, request } = await searchStoredJob({ examId: blueprint.examId, lookup });

    expect(candidates).toMatchObject([{ id: blueprint.id, role: blueprint.role }]);
    expect(request).toMatchObject({ role: "registro/redação" });

    const match = { id: blueprint.id, probability: 0.9 };
    vi.mocked(decideExamIdentity).mockResolvedValue(match);

    await expect(
      Promise.all(candidates.map((candidate) => decideStoredExam({ candidate, request }))),
    ).resolves.toStrictEqual([match]);

    expect(decideExamIdentity).toHaveBeenLastCalledWith({ candidates, request });
  });
});

describe(searchExamDates, () => {
  beforeEach(() => {
    lookupAnswers({ dates: [], source: null, status: "unknown" });
  });

  it("looks up the published days when no notice is stored", async () => {
    const source = { title: "Notice 1", url: NOTICE_URL };

    lookupAnswers({
      dates: [
        { date: "2027-01-17", label: "Objective test" },
        { date: "2027-01-24", label: "Written test" },
      ],
      oneDatePerCandidate: false,
      source,
      status: "official",
    });

    const lookup = lookupFor({
      examName: `Unstored Exam ${randomUUID()}`,
      examYear: 2027,
      targetPosition: "Analyst",
    });

    await expect(searchFor(lookup, null)).resolves.toStrictEqual([
      {
        date: "2027-01-17",
        estimated: false,
        label: "Objective test",
        registrationClosed: false,
        sitting: 0,
        source,
      },
      {
        date: "2027-01-24",
        estimated: false,
        label: "Written test",
        registrationClosed: false,
        sitting: 0,
        source,
      },
    ]);

    expect(findExamDate).toHaveBeenCalledWith(
      expect.objectContaining({
        abortSignal: expect.any(AbortSignal),
        role: "Analyst",
        today: TODAY,
        year: 2027,
      }),
    );
  });

  it("doesn't search when a stored official day answers it, but does when the stored days are estimates", async () => {
    const lookup = lookupFor({ examName: `Stored Exam ${randomUUID()}` });

    const day = {
      date: "2026-11-08",
      label: "Day 1",
      registrationClosed: false,
      sitting: 0,
      source: null,
    };

    await expect(
      searchFor(lookup, {
        blueprintId: randomUUID(),
        dates: [{ ...day, estimated: false }],
        pastYear: false,
      }),
    ).resolves.toStrictEqual([]);

    expect(findExamDate).not.toHaveBeenCalled();

    await searchFor(lookup, {
      blueprintId: randomUUID(),
      dates: [{ ...day, estimated: true }],
      pastYear: false,
    });

    expect(findExamDate).toHaveBeenCalledOnce();
  });

  it("doesn't look anything up when the learner gave their own day or books the test", async () => {
    await Promise.all([
      searchFor(
        lookupFor({ examName: `Own Day Exam ${randomUUID()}`, targetDate: "2027-03-01" }),
        null,
      ),
      searchFor(lookupFor({ examDay: "booked", examName: `Booked Test ${randomUUID()}` }), null),
    ]);

    expect(findExamDate).not.toHaveBeenCalled();
  });

  it("never guesses: a notice that isn't out leaves the date to be confirmed", async () => {
    lookupAnswers({ dates: [], source: null, status: "notPublished" });

    await expect(
      searchFor(lookupFor({ examName: `Unknown Exam ${randomUUID()}`, examYear: 2028 }), null),
    ).resolves.toStrictEqual([]);
  });

  it("fails when the search fails, so its step can try again", async () => {
    vi.mocked(findExamDate).mockRejectedValue(new Error("The search is down"));

    await expect(
      searchFor(lookupFor({ examName: `Unreachable Exam ${randomUUID()}` }), null),
    ).rejects.toThrow("The search is down");
  });
});

describe(toExamFacts, () => {
  const source = { title: "Notice 1", url: NOTICE_URL };

  const found = {
    date: "2027-01-10",
    estimated: false,
    label: "Objective test",
    registrationClosed: false,
    sitting: 0,
    source,
  };

  it("makes a searched day the goal's date, except in another month than the one the learner named", () => {
    const exam = { examName: `Unstored Exam ${randomUUID()}`, examYear: 2027 };

    expect(
      toExamFacts({
        lookup: lookupFor({ ...exam, examMonth: 1 }),
        searched: [found],
        stored: null,
      }),
    ).toStrictEqual({
      blueprintId: null,
      dates: [found],
      pastYear: false,
      targetDate: "2027-01-10",
    });

    expect(
      toExamFacts({
        lookup: lookupFor({ ...exam, examMonth: 3 }),
        searched: [found],
        stored: null,
      }),
    ).toStrictEqual({ blueprintId: null, dates: [found], pastYear: false, targetDate: null });
  });

  it("leaves the date for the learner to pick when the search found several sittings", () => {
    const testDates = ["2027-01-15", "2027-01-16", "2027-01-21"].map((date, sitting) => ({
      ...found,
      date,
      sitting,
    }));

    expect(
      toExamFacts({
        lookup: lookupFor({ examName: `Unstored Exam ${randomUUID()}` }),
        searched: testDates,
        stored: null,
      }).targetDate,
    ).toBeNull();
  });

  it("keeps a stored notice's days when the search found none", () => {
    const stored = {
      blueprintId: randomUUID(),
      dates: [{ ...found, estimated: true }],
      pastYear: false,
    };

    expect(
      toExamFacts({ lookup: lookupFor({ examName: "ENEM" }), searched: [], stored }),
    ).toStrictEqual({
      blueprintId: stored.blueprintId,
      dates: stored.dates,
      pastYear: false,
      targetDate: null,
    });
  });
});
