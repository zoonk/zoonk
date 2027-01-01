import { randomUUID } from "node:crypto";
import { decideExamIdentity } from "@zoonk/ai/tasks/research/exam-identity-decision";
import { db, eq, tables } from "@zoonk/db";
import { examBlueprintFixture, examFixture } from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { holdLock, waitForBlockedStatement } from "../../_test-utils/learner-lock";
import { uniqueWord } from "../identity/_test-utils/identity-mocks";
import { MAX_IDENTITY_CANDIDATES } from "../identity/_utils/text-search-sql";
import { buildExamIdentityKey } from "./exam-identity";
import { type ExamRequest, findOrCreateExam, lockExamNames, searchExam } from "./find-exam";

function examNamed(
  name: string,
  asked: Partial<ExamRequest> = {},
): ExamRequest & { country: string } {
  return {
    contentCountry: null,
    language: "pt",
    name,
    ownerId: null,
    searchTerms: [],
    ...asked,
    country: asked.country ?? "BR",
  };
}

function storedExam(name: string, country = "BR") {
  const identityKey = buildExamIdentityKey({ country, name, ownerId: null });
  return examFixture({ country, identityKey, language: "pt", name });
}

/** The model takes any two names that hold `word` for one exam. */
function takeForOne(word: string) {
  vi.mocked(decideExamIdentity).mockImplementation(async ({ candidates, request }) => {
    const same = candidates.find(({ name }) => name.includes(word) && request.name.includes(word));

    return same ? { id: same.id, probability: 0.9 } : null;
  });
}

/** Both runs have looked and found nothing by the time `write` runs, and neither has stored its own. */
async function storeMeanwhile<T>(runs: () => Promise<T>[], write: () => Promise<unknown>) {
  const gate = holdLock({ lock: lockExamNames });
  const pid = await gate.pid;
  const started = runs();

  try {
    await waitForBlockedStatement(pid, /pg_advisory_xact_lock/u, started.length);
    await write();
  } finally {
    gate.release();
  }

  await gate.done;
  return Promise.all(started);
}

describe(findOrCreateExam, () => {
  beforeEach(() => {
    vi.mocked(decideExamIdentity).mockReset();
    vi.mocked(decideExamIdentity).mockResolvedValue(null);
  });

  it("stores one exam for two people who name it their own way at the same moment", async () => {
    const bank = uniqueWord();
    takeForOne(bank);

    const [first, second] = await storeMeanwhile(
      () => [
        findOrCreateExam(examNamed(`Concurso do ${bank}`)),
        findOrCreateExam(examNamed(`Concurso Público do ${bank} do Brasil`)),
      ],
      () => Promise.resolve(),
    );

    expect(second?.id).toBe(first?.id);
    await expect(db.$count(tables.exams, eq(tables.exams.id, first?.id ?? ""))).resolves.toBe(1);
  });

  it("compares an exam stored meanwhile that five others match better", async () => {
    const [selection, asked, other] = [uniqueWord(), uniqueWord(), uniqueWord()];

    vi.mocked(decideExamIdentity).mockImplementation(async ({ candidates }) => {
      const same = candidates.find(({ name }) => name.includes(other));
      return same ? { id: same.id, probability: 0.9 } : null;
    });

    await Promise.all(
      Array.from({ length: MAX_IDENTITY_CANDIDATES }, (_, index) =>
        storedExam(`${selection} ${asked} ${index}`),
      ),
    );

    const newcomer = { id: "" };

    const [found] = await storeMeanwhile(
      () => [findOrCreateExam(examNamed(`${selection} ${asked}`))],
      async () => {
        newcomer.id = (await storedExam(`${selection} ${other}`)).id;
      },
    );

    expect(found?.id).toBe(newcomer.id);
  });

  it("leads a merged exam's name to the exam it became, asking no model", async () => {
    const name = `Concurso ${randomUUID()}`;
    const [survivor, merged] = await Promise.all([examFixture(), storedExam(name)]);

    await db
      .update(tables.exams)
      .set({ mergedIntoId: survivor.id })
      .where(eq(tables.exams.id, merged.id));

    await expect(findOrCreateExam(examNamed(name))).resolves.toMatchObject({ id: survivor.id });
    expect(decideExamIdentity).not.toHaveBeenCalled();
  });

  it("keeps a learner's own exam theirs, and never describes it to the model", async () => {
    const owner = await userFixture();
    const test = `Prova ${uniqueWord()}`;
    const own = await findOrCreateExam(examNamed(test, { ownerId: owner.id }));

    expect(own).toMatchObject({ ownerId: owner.id, visibility: "private" });
    expect(decideExamIdentity).not.toHaveBeenCalled();

    const { candidates, exam } = await searchExam(examNamed(test));

    expect(exam).toBeNull();
    expect(candidates.map(({ id }) => id)).not.toContain(own.id);
  });
});

describe(searchExam, () => {
  it("offers the exam a rare word names before every other selection", async () => {
    const agency = uniqueWord();

    const [theirs] = await Promise.all([
      storedExam(agency),
      ...Array.from({ length: MAX_IDENTITY_CANDIDATES + 1 }, () =>
        storedExam(`Concurso Público Federal ${uniqueWord()}`),
      ),
    ]);

    const { candidates } = await searchExam(examNamed(`Concurso Público Federal ${agency}`));

    expect(candidates[0]?.id).toBe(theirs.id);
  });

  it("offers an exam run the same everywhere under either country, and never another country's to a learner who said theirs", async () => {
    const name = `Matura ${uniqueWord()}`;

    const [everywhere, polish, czech] = await Promise.all([
      storedExam(`${name} International`, "ZZ"),
      storedExam(`${name} Polska`, "PL"),
      storedExam(`${name} Česko`, "CZ"),
    ]);

    const offered = async (contentCountry: string | null) => {
      const request = examNamed(name, { contentCountry, country: "PL" });
      return (await searchExam(request)).candidates.map(({ id }) => id);
    };

    await expect(offered(null)).resolves.toStrictEqual(
      expect.arrayContaining([everywhere.id, polish.id, czech.id]),
    );

    const theirs = await offered("PL");

    expect(theirs).toStrictEqual(expect.arrayContaining([everywhere.id, polish.id]));
    expect(theirs).not.toContain(czech.id);
  });

  it("finds an exam by the name learners read it under", async () => {
    const exam = await examBlueprintFixture({ country: "RU", language: "ru", name: "ЕГЭ" });
    const shown = `Unified State Exam ${randomUUID()}`;

    await db
      .insert(tables.examBlueprintWords)
      .values({ examBlueprintId: exam.id, language: "en", words: { ЕГЭ: shown } });

    await expect(
      searchExam(examNamed(shown, { country: "RU", language: "en-GB" })),
    ).resolves.toMatchObject({ exam: { id: exam.examId } });
  });
});
