import { randomUUID } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { transcribeSpeech } from "@zoonk/ai/tasks/language/transcribe-speech";
import { eq, foundRow, sql, tables } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { recordAiExits } from "../_test-utils/record-ai-exits";
import { type SchoolWorld, makeSchoolWorld } from "../_test-utils/school-world";
import { setSettings } from "../_test-utils/set-settings";
import { ready } from "../_test-utils/test-school";
import { askSchool, changeSchool } from "../access/run-school-capability";
import { sayAiChoice } from "../ai/family-no";
import { type AiHelp } from "../places/place-schema";
import { giveWork } from "../work/give-work";
import { makePiece } from "./_test-utils/make-piece";
import { hearPiece } from "./hear-piece";
import { heardInPerson } from "./heard-in-person";
import { loadReadingTexts } from "./load-reading-texts";
import { finishReading, seeReadAloud, startReading } from "./read-aloud";
import { startPlace } from "./reading-place";
import { listTextsFor } from "./reading-texts";
import { seeClassReading } from "./see-class-reading";

vi.mock("@zoonk/ai/tasks/language/transcribe-speech", { spy: true });

/** A hum nothing else in the database could hold, in the forms a recording could be kept in. */
const PIECE = makePiece({ quietAfterMs: 500, quietBeforeMs: 500, soundMs: 5000 });

const KEPT_AS = [Buffer.from(PIECE).toString("base64"), Buffer.from(PIECE).toString("hex")].map(
  (whole) => whole.slice(60_000, 60_060),
);

let text: string;
let textId: string;
let world: SchoolWorld;

/** The tool's switch, and what the class's grade may do with AI. */
const setTools = (aiTools: { readAloud?: boolean }, help: AiHelp = "on") =>
  setSettings(world.home.schoolId, { ai: { "6": help }, aiTools });

/** Her mother's own word, from her page. */
const sayAi = async (mayUse: boolean) =>
  ready(
    world.as("mother", () => changeSchool(sayAiChoice, { mayUse, personId: world.home.personId })),
  );

const asStudent = <T>(run: () => Promise<T>) => world.as("student", run);

const giveText = () =>
  world.as("mathTeacher", () =>
    changeSchool(giveWork, {
      classSubjectId: world.home.classSubjectId,
      dueOn: null,
      enrollmentIds: [world.home.enrollmentId],
      work: { kind: "readAloud", textId },
    }),
  );

async function begin(assignmentId?: string) {
  const given = assignmentId ?? (await ready(giveText())).assignmentId;

  const attempt = await ready(asStudent(() => changeSchool(startReading, { assignmentId: given })));

  return { assignmentId: given, attempt, workId: attempt.workId };
}

function hears(words: string) {
  vi.mocked(transcribeSpeech).mockResolvedValueOnce({ data: { text: words } } as Awaited<
    ReturnType<typeof transcribeSpeech>
  >);
}

type Attempt = { attemptId: string; workId: string };

/** Holds the next hearing open until it's told what was said. */
function holdHearing() {
  const held = Promise.withResolvers<Awaited<ReturnType<typeof transcribeSpeech>>>();
  vi.mocked(transcribeSpeech).mockImplementationOnce(() => held.promise);

  return (words: string) =>
    held.resolve({ data: { text: words } } as Awaited<ReturnType<typeof transcribeSpeech>>);
}

const say = (attempt: Attempt, number: number) =>
  asStudent(() => hearPiece({ ...attempt, audio: PIECE, number }));

const finish = (attempt: Attempt) => ready(asStudent(() => changeSchool(finishReading, attempt)));

/** Every column of a school's own tables that could hold one, read from inside the school. */
async function findKeptSound(): Promise<string[]> {
  const found = await world.within(async (client) => {
    const columns = (
      await client.execute<{ name: string; table: string }>(sql`
      SELECT table_name AS "table", column_name AS name FROM information_schema.columns
      WHERE table_schema = 'public'
        AND data_type IN ('ARRAY', 'bytea', 'character varying', 'jsonb', 'text')
        AND table_name IN ('assignments', 'concerns', 'school_history', 'school_receipts', 'works', 'work_answers')`)
    ).rows;

    expect(columns.length).toBeGreaterThan(20);

    const kept: string[] = [];

    for (const { name, table } of columns) {
      // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
      const { rows } = await client.execute<{ count: number }>(sql`
        SELECT (xpath('/table/row/count/text()', query_to_xml(format(
          'SELECT count(*) AS count FROM %I WHERE %I::text LIKE ANY (%L::text[])',
          ${table}::text, ${name}::text, ${sql.param(KEPT_AS.map((part) => `%${part}%`))}::text[]
        ), false, false, '')))[1]::text::int AS count`);

      if (rows[0]?.count !== 0) {
        kept.push(`${table}.${name}`);
      }
    }

    return kept;
  });

  return found ?? ["not read"];
}

describe("reading aloud", () => {
  const exits = recordAiExits();

  /** The page doesn't offer to listen, and what a phone sends anyway reaches no model. */
  async function expectUnheard({
    assignmentId,
    attempt,
  }: {
    assignmentId: string;
    attempt: Attempt;
  }) {
    const seen = await ready(asStudent(() => askSchool(seeReadAloud, { assignmentId })));

    expect(seen).toMatchObject({ canListen: false });

    await say(attempt, 0);

    expect(transcribeSpeech).not.toHaveBeenCalled();
    expect(exits).toStrictEqual([]);
  }

  beforeAll(async () => {
    world = await makeSchoolWorld();
    await loadReadingTexts();
    const texts = await listTextsFor({ age: 11, languages: ["en"] });
    const crow = texts.find(({ title }) => title === "The Crow and the Pitcher");
    textId = crow?.id ?? "";
    text = crow?.text ?? "";
  });

  beforeEach(async () => {
    vi.mocked(transcribeSpeech).mockReset();
    await setTools({ readAloud: true });
  });

  it("follows a child to the end and keeps numbers and hard words, never the sound", async () => {
    const { assignmentId, attempt, workId } = await begin();
    const words = text.split(/\s+/u);
    const half = Math.floor(words.length / 2);

    hears(words.slice(0, half).join(" ").replace("pitcher", "picture"));
    const first = await say(attempt, 0);

    expect(first).toStrictEqual({ at: half, status: "heard" });

    // The same piece again after a lost answer moves nothing, and nobody hears it twice.

    await expect(say(attempt, 0)).resolves.toStrictEqual({ at: half, status: "heard" });

    hears(words.slice(half).join(" "));

    await expect(say(attempt, 1)).resolves.toStrictEqual({ at: words.length, status: "heard" });

    // Two pieces of 5 seconds of voice with a second of quiet between them.
    const { hardWords, pace } = await finish(attempt);

    expect(hardWords).toStrictEqual(["pitcher"]);
    expect(pace).toBe(Math.round(((words.length - 1) * 60) / 11));

    const work = await world.within((client) =>
      client.query.works.findFirst({ where: { id: workId } }).then(foundRow),
    );

    expect(work).toMatchObject({ fileUrls: [], place: null, state: "finished", words: null });

    expect(work?.firstRead).toStrictEqual({
      isSure: true,
      kind: "reading",
      missed: [words.indexOf("pitcher")],
      pace,
      read: words.length,
      sentMs: 12_000,
    });

    await expect(findKeptSound()).resolves.toStrictEqual([]);

    // The search does find one that was kept.
    const keep = (sound: string | null) =>
      world.within((client) =>
        client.update(tables.works).set({ words: sound }).where(eq(tables.works.id, workId)),
      );

    await keep(Buffer.from(PIECE).toString("base64"));

    await expect(findKeptSound()).resolves.toStrictEqual(["works.words"]);

    await keep(null);

    const seen = await ready(asStudent(() => askSchool(seeReadAloud, { assignmentId })));

    expect(seen).toMatchObject({ isDone: true, months: [{ pace }], result: { pace } });

    const read = await ready(
      world.as("mathTeacher", () => askSchool(seeClassReading, { assignmentId })),
    );

    expect(read).toMatchObject({
      range: { from: expect.any(Number), source: "https://eric.ed.gov/?id=ED594994" },
      students: [{ reading: { pace } }],
    });
  });

  it("sends a voice only to the one transcriber, with no name and the text left out", async () => {
    const { attempt } = await begin();
    hears("In a spell of dry weather");
    await say(attempt, 0);

    expect(transcribeSpeech).toHaveBeenCalledExactlyOnceWith({
      analytics: { contentScope: "personal" },
      audio: PIECE,
      language: "en",
      model: "microsoft/mai-transcribe-2.5",
    });
  });

  it("gives no number when nobody could listen, and keeps nothing of what was said", async () => {
    const { assignmentId, attempt } = await begin();

    vi.mocked(transcribeSpeech).mockRejectedValueOnce(
      Object.assign(new Error("No provider keeps nothing"), {
        requestBodyValues: { audio: PIECE },
      }),
    );

    await expect(say(attempt, 0)).resolves.toStrictEqual({ at: 0, status: "heard" });

    hears(text);
    await say(attempt, 1);

    await expect(finish(attempt)).resolves.toStrictEqual({ hardWords: [], pace: null });
    await expect(findKeptSound()).resolves.toStrictEqual([]);

    const read = await ready(
      world.as("mathTeacher", () => askSchool(seeClassReading, { assignmentId })),
    );

    expect(read.students).toMatchObject([{ reading: null }]);
  });

  it("asks for each piece once, however many times and however close together it's sent", async () => {
    const { attempt } = await begin();

    vi.mocked(transcribeSpeech).mockResolvedValue({ data: { text: "In a spell" } } as Awaited<
      ReturnType<typeof transcribeSpeech>
    >);

    await Promise.all([say(attempt, 0), say(attempt, 0), say(attempt, 0)]);
    await say(attempt, 0);
    await say(attempt, 7);

    expect(transcribeSpeech).toHaveBeenCalledOnce();
  });

  it("refuses the next start after a day of beginning again, across every try", async () => {
    const { assignmentId, attempt, workId } = await begin();
    await finish(attempt);

    await world.within((client) =>
      client
        .update(tables.works)
        .set({
          firstRead: {
            isSure: false,
            kind: "reading",
            missed: [],
            pace: 0,
            read: 0,
            sentMs: 21 * 60_000,
          },
        })
        .where(eq(tables.works.id, workId))
        .returning()
        .then(foundRow),
    );

    await expect(
      asStudent(() => changeSchool(startReading, { assignmentId })),
    ).resolves.toMatchObject({ reason: "enoughForToday", status: "refused" });

    await world.within((client) =>
      client.delete(tables.works).where(eq(tables.works.id, workId)).returning().then(foundRow),
    );
  });

  it("counts what was said on another day on that day alone, when the same reading begins again", async () => {
    const { assignmentId, workId } = await begin();

    await world.within((client) =>
      client
        .update(tables.works)
        .set({
          place: startPlace({ attemptId: randomUUID(), sentMs: 21 * 60_000 }),
          updatedAt: new Date(Date.now() - MS_PER_DAY),
        })
        .where(eq(tables.works.id, workId))
        .returning()
        .then(foundRow),
    );

    const start = () => asStudent(() => changeSchool(startReading, { assignmentId }));

    await expect(start()).resolves.toMatchObject({ status: "ready" });
    await expect(start()).resolves.toMatchObject({ status: "ready" });
  });

  it("leaves nothing when a server stops in the middle, and the child begins again", async () => {
    const { assignmentId, attempt, workId } = await begin();

    // It never answers, as one that died wouldn't.
    vi.mocked(transcribeSpeech).mockImplementationOnce(() => new Promise(() => {}));
    void say(attempt, 0);

    await vi.waitFor(() => expect(transcribeSpeech).toHaveBeenCalledOnce(), { timeout: 10_000 });

    await expect(findKeptSound()).resolves.toStrictEqual([]);

    const again = await begin(assignmentId);

    expect(again.workId).toBe(workId);

    hears("In a spell of dry weather");

    await expect(say(again.attempt, 0)).resolves.toMatchObject({ at: 6 });
  });

  it("throws away what comes back for an attempt they left, and never counts it in the next one", async () => {
    const { assignmentId, attempt } = await begin();
    const answerFirst = holdHearing();
    const first = say(attempt, 0);
    await vi.waitFor(() => expect(transcribeSpeech).toHaveBeenCalledOnce(), { timeout: 10_000 });

    // They begin again and say nothing, and only then the first answer comes.
    const { attempt: next } = await begin(assignmentId);
    const answerNext = holdHearing();
    const silent = say(next, 0);
    await vi.waitFor(() => expect(transcribeSpeech).toHaveBeenCalledTimes(2), { timeout: 10_000 });
    answerFirst(text);

    await expect(first).resolves.toStrictEqual({ status: "notThere" });

    answerNext("");

    await expect(silent).resolves.toStrictEqual({ at: 0, status: "heard" });

    await expect(asStudent(() => changeSchool(finishReading, attempt))).resolves.toMatchObject({
      reason: "notStarted",
    });

    await expect(finish(next)).resolves.toStrictEqual({ hardWords: [], pace: null });
  });

  it("gives no number when somebody at home says no while a piece is being heard", async () => {
    const { attempt } = await begin();
    const answer = holdHearing();
    const heard = say(attempt, 0);
    await vi.waitFor(() => expect(transcribeSpeech).toHaveBeenCalledOnce(), { timeout: 10_000 });

    await sayAi(false);

    answer(text);

    await expect(heard).resolves.toStrictEqual({ at: 0, status: "heard" });
    await expect(finish(attempt)).resolves.toStrictEqual({ hardWords: [], pace: null });

    await sayAi(true);
  });

  it("can't be given with the tool off, and isn't heard for a family that said no", async () => {
    await setTools({});

    await expect(giveText()).resolves.toMatchObject({ reason: "notThere", status: "refused" });

    await setTools({ readAloud: true });
    const { assignmentId, attempt } = await begin();
    const { enrollmentId } = world.home;

    await sayAi(false);

    await expectUnheard({ assignmentId, attempt });

    await ready(
      world.as("mathTeacher", () => changeSchool(heardInPerson, { assignmentId, enrollmentId })),
    );

    const done = await ready(asStudent(() => askSchool(seeReadAloud, { assignmentId })));

    expect(done).toMatchObject({ isDone: true, result: { pace: null } });

    await sayAi(true);
  });

  it("is neither given nor heard in a grade the school left off", async () => {
    await setTools({ readAloud: true });
    const { assignmentId, attempt } = await begin();
    await setTools({ readAloud: true }, "off");

    await expect(giveText()).resolves.toMatchObject({ reason: "notThere", status: "refused" });

    await expectUnheard({ assignmentId, attempt });
  });

  it("has no way to store a sound: nothing in this folder can write a file", () => {
    const files = readdirSync(import.meta.dirname, { recursive: true, withFileTypes: true })
      .filter((file) => file.isFile() && file.name.endsWith(".ts") && !file.name.includes(".test."))
      .map((file) => readFileSync(resolve(file.parentPath, file.name), "utf8"));

    expect(files.length).toBeGreaterThan(8);

    expect(
      files.filter((code) => /blob|node:fs|store-work-file|console\./u.test(code)),
    ).toStrictEqual([]);
  });
});
