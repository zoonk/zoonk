import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { type AiExit, watchAiExits } from "@zoonk/ai/ai-lock";
import { transcribeSpeech } from "@zoonk/ai/tasks/language/transcribe-speech";
import { type Filter, db, eq, foundRow, matching, sql, tables } from "@zoonk/db";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { type SchoolWorld, makeSchoolWorld } from "../_test-utils/school-world";
import { askSchool, changeSchool } from "../access/run-school-capability";
import { workInSchool } from "../access/work-in-school";
import { AI_CONSENT } from "../ai/may-use-ai";
import { giveWork } from "../work/give-work";
import { makePiece } from "./_test-utils/make-piece";
import { hearPiece } from "./hear-piece";
import { heardInPerson } from "./heard-in-person";
import { loadReadingTexts } from "./load-reading-texts";
import { finishReading, seeReadAloud, startReading } from "./read-aloud";
import { listTextsFor } from "./reading-texts";
import { seeClassReading } from "./see-class-reading";

vi.mock("@zoonk/ai/tasks/language/transcribe-speech", { spy: true });

/** A hum nothing else in the database could hold, in the forms a recording could be kept in. */
const PIECE = makePiece({ quietAfterMs: 500, quietBeforeMs: 500, soundMs: 5000 });

const KEPT_AS = [Buffer.from(PIECE).toString("base64"), Buffer.from(PIECE).toString("hex")].map(
  (whole) => whole.slice(60_000, 60_060),
);

const exits: AiExit[] = [];
let stop: () => void;
let text: string;
let textId: string;
let world: SchoolWorld;

function inSchool<T>(run: Parameters<typeof workInSchool<T>>[1]) {
  return workInSchool(world.home.schoolId, run);
}

/** The tool's switch, and what the class's grade may do with AI. */
async function setTools(aiTools: object, help = "on") {
  const where = { id: world.home.schoolId } satisfies Filter<"schools">;
  const { settings } = foundRow(await db.query.schools.findFirst({ where }));

  await db
    .update(tables.schools)
    .set({ settings: { ...(settings as object), ai: { "6": help }, aiTools } })
    .where(matching.schools(where));
}

function ready<Data>(answer: { status: string }): Data {
  if (answer.status !== "ready" || !("data" in answer)) {
    throw new Error(`Expected it to be ready: ${JSON.stringify(answer)}`);
  }

  return answer.data as Data;
}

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
  const given = assignmentId ?? ready<{ assignmentId: string }>(await giveText()).assignmentId;
  const started = await asStudent(() => changeSchool(startReading, { assignmentId: given }));
  const attempt = ready<{ attemptId: string; workId: string }>(started);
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

const finish = async (attempt: Attempt) =>
  ready<{ hardWords: string[]; pace: number | null }>(
    await asStudent(() => changeSchool(finishReading, attempt)),
  );

/** Every column of a school's own tables that could hold one, read from inside the school. */
async function findKeptSound(): Promise<string[]> {
  const found = await inSchool(async ({ db: client }) => {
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
  beforeAll(async () => {
    world = await makeSchoolWorld();
    await loadReadingTexts();
    const texts = await listTextsFor({ age: 11, languages: ["en"] });
    const crow = texts.find(({ title }) => title === "The Crow and the Pitcher");
    textId = crow?.id ?? "";
    text = crow?.text ?? "";
  });

  beforeEach(async () => {
    exits.length = 0;
    stop = watchAiExits((exit) => exits.push(exit));
    vi.mocked(transcribeSpeech).mockReset();
    await setTools({ readAloud: true });
  });

  afterEach(() => stop());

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

    const work = await inSchool(({ db: client }) =>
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
      inSchool(({ db: client }) =>
        client.update(tables.works).set({ words: sound }).where(eq(tables.works.id, workId)),
      );

    await keep(Buffer.from(PIECE).toString("base64"));

    await expect(findKeptSound()).resolves.toStrictEqual(["works.words"]);

    await keep(null);

    const seen = ready<object>(await asStudent(() => askSchool(seeReadAloud, { assignmentId })));

    expect(seen).toMatchObject({ isDone: true, months: [{ pace }], result: { pace } });

    const read = ready<object>(
      await world.as("mathTeacher", () => askSchool(seeClassReading, { assignmentId })),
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

    const read = ready<{ students: object[] }>(
      await world.as("mathTeacher", () => askSchool(seeClassReading, { assignmentId })),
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

    await inSchool(({ db: client }) =>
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

    await inSchool(({ db: client }) =>
      client.delete(tables.works).where(eq(tables.works.id, workId)).returning().then(foundRow),
    );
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
    const { personId } = world.home;
    const answer = holdHearing();
    const heard = say(attempt, 0);
    await vi.waitFor(() => expect(transcribeSpeech).toHaveBeenCalledOnce(), { timeout: 10_000 });

    await inSchool(({ db: client }) =>
      client
        .insert(tables.schoolConsents)
        .values({
          answer: false,
          answeredAt: new Date(),
          answeredBy: "Her mother",
          personId,
          proof: "At the office",
          purpose: AI_CONSENT,
        })
        .returning()
        .then(foundRow),
    );

    answer(text);

    await expect(heard).resolves.toStrictEqual({ at: 0, status: "heard" });
    await expect(finish(attempt)).resolves.toStrictEqual({ hardWords: [], pace: null });

    await inSchool(({ db: client }) =>
      client.delete(tables.schoolConsents).where(eq(tables.schoolConsents.personId, personId)),
    );
  });

  it("can't be given with the tool off, and isn't heard for a family that said no", async () => {
    await setTools({});

    await expect(giveText()).resolves.toMatchObject({ reason: "notThere", status: "refused" });

    await setTools({ readAloud: true });
    const { assignmentId, attempt } = await begin();
    const { enrollmentId, personId } = world.home;

    await inSchool(({ db: client }) =>
      client
        .insert(tables.schoolConsents)
        .values({
          answer: false,
          answeredAt: new Date(),
          answeredBy: "Her mother",
          personId,
          proof: "At the office",
          purpose: AI_CONSENT,
        })
        .returning()
        .then(foundRow),
    );

    const seen = ready<object>(await asStudent(() => askSchool(seeReadAloud, { assignmentId })));

    expect(seen).toMatchObject({ canListen: false });

    await say(attempt, 0);

    expect(transcribeSpeech).not.toHaveBeenCalled();
    expect(exits).toStrictEqual([]);

    ready(
      await world.as("mathTeacher", () =>
        changeSchool(heardInPerson, { assignmentId, enrollmentId }),
      ),
    );

    const done = ready<object>(await asStudent(() => askSchool(seeReadAloud, { assignmentId })));

    expect(done).toMatchObject({ isDone: true, result: { pace: null } });

    await inSchool(({ db: client }) =>
      client.delete(tables.schoolConsents).where(eq(tables.schoolConsents.personId, personId)),
    );
  });

  it("is neither given nor heard in a grade the school left off", async () => {
    await setTools({ readAloud: true });
    const { assignmentId, attempt } = await begin();
    await setTools({ readAloud: true }, "off");

    await expect(giveText()).resolves.toMatchObject({ reason: "notThere", status: "refused" });

    const seen = ready<object>(await asStudent(() => askSchool(seeReadAloud, { assignmentId })));

    expect(seen).toMatchObject({ canListen: false });

    await say(attempt, 0);

    expect(transcribeSpeech).not.toHaveBeenCalled();
    expect(exits).toStrictEqual([]);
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
