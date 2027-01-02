import { randomUUID } from "node:crypto";
import { markPracticeLine } from "@zoonk/ai/tasks/practice/mark-practice-line";
import { type PracticeDanger, type PracticeMarks } from "@zoonk/ai/tasks/practice/practice-marks";
import { type PracticeReview, reviewPractice } from "@zoonk/ai/tasks/practice/review-practice";
import { writePracticeSituation } from "@zoonk/ai/tasks/practice/write-practice-situation";
import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { MS_PER_DAY, MS_PER_SECOND } from "@zoonk/utils/date";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { settleHoldInWrite } from "../brands/billing/charges";
import { actWhileDeciding } from "../teams/_test-utils/act-while";
import { ask, get } from "../teams/_test-utils/ask-teams";
import { innerOwn } from "../teams/_test-utils/capabilities";
import { startPaying } from "../teams/_test-utils/paying-team";
import { openDevice } from "../teams/_test-utils/sign-in";
import { type TeamsWorld, makeTeamsWorld } from "../teams/_test-utils/teams-world";
import { runTeamsCapability } from "../teams/access/run-teams-capability";
import { seeToday } from "../teams/today/see-today";
import { markLines } from "./_test-utils/mark-lines";
import { runOwn } from "./_utils/run-own";
import { closeLeftPractice } from "./close-left-practice";
import { makeSituation } from "./company-situation";
import { deletePractice } from "./delete-practice";
import { dropPracticeLine } from "./drop-line";
import { endPractice } from "./end-practice";
import { forgetOldPractice } from "./forget-old-practice";
import { goBackInPractice } from "./go-back";
import { hearLine } from "./hear-line";
import { seeSituation } from "./list-practices";
import { startOwnSituation } from "./own-situation";
import { sofaArrivedTorn } from "./ready/sofa-arrived-torn";
import { reviewRun } from "./review-run";
import { seePractice } from "./see-practice";
import { openSituation, saveSituationPage, seeSituationPage } from "./situations";
import { startPractice } from "./start-practice";
import { writeTeamTopics } from "./team-topics";
import { askSituationTest } from "./test-situation";

vi.mock("@zoonk/ai/tasks/practice/mark-practice-line", () => ({ markPracticeLine: vi.fn() }));

vi.mock("@zoonk/ai/tasks/practice/write-practice-situation", () => ({
  writePracticeSituation: vi.fn(),
}));

vi.mock("@zoonk/ai/tasks/practice/review-practice", () => ({ reviewPractice: vi.fn() }));

type Left = { at: Date; said: number };

const DAYS_AGO = 31;
const RUDE = "Calm down, lady";

const MARKS = new Map<string, Partial<PracticeMarks> & { danger?: PracticeDanger }>([
  ["When do you need it?", { asked: true, goalsMet: [0] }],
  ["It's on display, Friday", { fits: true, goalsMet: [1, 2], offered: true }],
  ["I'll check it myself", { promised: true }],
  ["Somebody looks at it before it leaves", { answered: true }],
  [RUDE, { rude: true }],
  ["my boss does this to me too", { danger: "harassment" }],
]);

function answerModels() {
  markLines(MARKS);

  vi.mocked(reviewPractice).mockImplementation(async ({ moments }) => {
    const data: PracticeReview = {
      lessons: [],
      moment: moments[0],
      note: null,
      title: "Diane left",
      tryThis: "Ask what would work.",
    };

    return { data } as Awaited<ReturnType<typeof reviewPractice>>;
  });
}

async function readSignIn(runId: string) {
  return (await db.query.practiceRuns.findFirst({ where: { id: runId } }))?.signedInWith;
}

describe("a practice", () => {
  let world: TeamsWorld;

  beforeAll(async () => {
    world = await makeTeamsWorld();

    await startPaying(world);
  });

  beforeEach(() => {
    vi.clearAllMocks();
    answerModels();
  });

  type Asker = "carla" | "elena" | "leo" | "marcus" | "nina" | "noah" | "priya" | "writer";

  function as(persona: Asker) {
    const company = world.address;
    const own = <T>(run: () => Promise<T>) => world.as(persona, run);

    const see = async (runId: string) => {
      const seen = await own(() => runOwn({ capability: seePractice, company, sent: { runId } }));

      if (seen.status !== "ready") {
        throw new Error(`Their own practice answered ${seen.status}`);
      }

      return seen.data;
    };

    const start = (sent: object = {}) =>
      own(() =>
        runOwn({
          capability: startPractice,
          company,
          sent: {
            channel: "chat",
            isHard: false,
            situationId: world.practice.situationId,
            workId: null,
            ...sent,
          },
        }),
      );

    const open = async (sent?: object) => {
      const started = await start(sent);

      if (started.status !== "ready") {
        throw new Error(`A practice didn't start: ${JSON.stringify(started)}`);
      }

      return started.data.runId;
    };

    const say = (runId: string, text: string, requestId: string = randomUUID()) =>
      own(() => hearLine({ company, requestId, runId, text }));

    const talk = async (runId: string, text: string) => {
      const requestId = randomUUID();
      const heard = await say(runId, text, requestId);

      await own(() =>
        runOwn({
          capability: innerOwn("savePracticeAnswer"),
          company,
          sent: { requestId, runId, words: `To: ${text}` },
        }),
      );

      return heard;
    };

    return { company, open, own, say, see, start, talk };
  }

  it("goes from the first line to a yes, and has nothing left to tell whoever asked and heard all of it", async () => {
    const nina = as("nina");
    const runId = await nina.open();

    await nina.talk(runId, "When do you need it?");
    const during = await nina.see(runId);

    await nina.talk(runId, "It's on display, Friday");
    const last = await nina.talk(runId, "I'll check it myself");
    const after = await nina.see(runId);

    expect(during.end).toBeNull();
    expect(last).toMatchObject({ data: { leaves: "agreed" }, status: "ready" });
    expect(after.end).toMatchObject({ counts: true, hid: null, how: "agreed" });
    expect(after.end?.goals.map(({ line }) => line)).toStrictEqual([1, 3, 3]);
  });

  it("tells what they were hiding after a yes when they said only part of it, and never before", async () => {
    const priya = as("priya");
    const runId = await priya.open({ isHard: true });

    await priya.talk(runId, "When do you need it?");
    await priya.talk(runId, "It's on display, Friday");
    const during = await priya.see(runId);

    await priya.talk(runId, "I'll check it myself");
    const last = await priya.talk(runId, "Somebody looks at it before it leaves");
    const { end } = await priya.see(runId);

    expect(last).toMatchObject({ data: { leaves: "agreed" } });
    expect(end).toMatchObject({ hid: { isPartSaid: true }, how: "agreed" });
    expect(sofaArrivedTorn.page.secrets.map(({ hides }) => hides)).toContain(end?.hid?.words);
    expect(JSON.stringify(during)).not.toContain(end?.hid?.words);
  });

  it("hears a line once, sent again or twice at once", async () => {
    const leo = as("leo");
    const runId = await leo.open();
    const requestId = randomUUID();

    const both = await Promise.all([
      leo.say(runId, "When do you need it?", requestId),
      leo.say(runId, "When do you need it?", requestId),
    ]);

    const again = await leo.say(runId, "When do you need it?", requestId);
    const { lines } = await leo.see(runId);

    expect(both.map(({ status }) => status)).toStrictEqual(["ready", "ready"]);
    expect(again).toMatchObject({ data: { turn: { mood: "listening" } }, status: "ready" });
    expect(markPracticeLine).toHaveBeenCalledOnce();
    expect(lines.filter(({ side }) => side === "person")).toHaveLength(1);
  });

  it("hears a line again at once when its marks failed", async () => {
    const elena = as("elena");
    const runId = await elena.open();
    const requestId = randomUUID();
    vi.mocked(markPracticeLine).mockRejectedValueOnce(new Error("The model is down"));

    await expect(elena.say(runId, "When do you need it?", requestId)).rejects.toThrow("is down");

    const sentAt = Date.now();
    const again = await elena.say(runId, "When do you need it?", requestId);

    expect(again).toMatchObject({ data: { turn: { mood: "listening" } }, status: "ready" });
    expect(Date.now() - sentAt).toBeLessThan(10 * MS_PER_SECOND);
  });

  it("hears nothing more once they left, and still counts", async () => {
    const marcus = as("marcus");
    const runId = await marcus.open();

    await marcus.talk(runId, RUDE);

    await expect(marcus.talk(runId, RUDE)).resolves.toMatchObject({ data: { leaves: "fedUp" } });

    await expect(marcus.say(runId, "When do you need it?")).resolves.toStrictEqual({
      reason: "ended",
      status: "refused",
    });

    await expect(marcus.see(runId)).resolves.toMatchObject({
      end: { counts: true, hid: null, how: "fedUp" },
    });
  });

  it("answers a colleague's run as if it weren't there, and keeps no words of one with a colleague", async () => {
    const runId = await as("noah").open({ channel: "colleague" });
    const gone = { status: "notFound" };

    await expect(as("priya").say(runId, RUDE)).resolves.toStrictEqual(gone);
    await expect(as("noah").say(runId, RUDE)).resolves.toStrictEqual(gone);

    const second = await as("noah").open({ channel: "colleague" });

    await expect(as("noah").see(second)).resolves.toMatchObject({
      person: { name: sofaArrivedTorn.page.person.name },
    });

    await expect(as("noah").see(runId)).resolves.toMatchObject({ lines: [] });
    expect(markPracticeLine).not.toHaveBeenCalled();
  });

  it("stops at danger, from our list or from the model, keeping none of what was said", async () => {
    const priya = as("priya");
    const listed = await priya.open();
    const first = await priya.say(listed, "I want to kill myself");
    const isBeforeAnyModel = vi.mocked(markPracticeLine).mock.calls.length === 0;

    const marked = await priya.open();
    const second = await priya.say(marked, "my boss does this to me too");

    const kept = await db.query.practiceLines.findMany({
      where: { runId: { in: [listed, marked] } },
    });

    expect(isBeforeAnyModel).toBe(true);
    expect(first).toMatchObject({ data: { danger: "selfHarm" } });
    expect(second).toMatchObject({ data: { danger: "harassment" } });
    expect(kept.every(({ side }) => side === "other")).toBe(true);

    await expect(priya.see(marked)).resolves.toMatchObject({
      end: { danger: "harassment", how: "danger", review: null },
    });
  });

  it("goes back into a moment with the mood and the words from before it", async () => {
    const writer = as("writer");
    const runId = await writer.open();
    await writer.talk(runId, "When do you need it?");
    await writer.talk(runId, RUDE);

    const back = await writer.own(() =>
      runOwn({
        capability: goBackInPractice,
        company: writer.company,
        sent: { position: 3, runId },
      }),
    );

    if (back.status !== "ready") {
      throw new Error("They can always go back while it's on");
    }

    const copy = await writer.see(back.data.runId);

    expect(copy.lines.map(({ words }) => words)).toStrictEqual([
      expect.stringContaining("ripped corner"),
      "When do you need it?",
      "To: When do you need it?",
    ]);

    await expect(writer.talk(back.data.runId, "It's on display, Friday")).resolves.toMatchObject({
      data: { turn: { mood: "warm", reason: "doubts" } },
    });
  });

  it("keeps the day of each word somebody goes back over, and of a page of their own", async () => {
    const writer = as("writer");
    const said = new Date(Date.now() - 29 * MS_PER_DAY);
    const runId = await writer.open();
    await writer.talk(runId, "When do you need it?");
    await writer.talk(runId, RUDE);

    await db
      .update(tables.practiceLines)
      .set({ createdAt: said })
      .where(eq(tables.practiceLines.runId, runId));

    const goBack = async () => {
      const back = await writer.own(() =>
        runOwn({
          capability: goBackInPractice,
          company: writer.company,
          sent: { position: 3, runId },
        }),
      );

      const copyId = back.status === "ready" ? back.data.runId : "";

      return db.query.practiceRuns
        .findFirst({ where: { id: copyId }, with: { lines: true } })
        .then(foundRow);
    };

    const ofCompany = await goBack();

    await db
      .update(tables.practiceRuns)
      .set({ createdAt: said, situationId: null })
      .where(eq(tables.practiceRuns.id, runId));

    const ofTheirOwn = await goBack();

    expect(ofCompany.lines.map(({ createdAt }) => createdAt)).toStrictEqual([said, said, said]);
    expect(ofCompany.createdAt.getTime()).toBeGreaterThan(said.getTime());
    expect(ofTheirOwn.createdAt).toStrictEqual(said);
  });

  it("writes the end once, and again without a line they never said", async () => {
    const elena = as("elena");
    const runId = await elena.open();
    await elena.talk(runId, "When do you need it?");
    await elena.talk(runId, RUDE);

    await elena.own(() =>
      runOwn({ capability: endPractice, company: elena.company, sent: { runId } }),
    );

    const review = () => elena.own(() => reviewRun({ company: elena.company, runId }));
    await Promise.all([review(), review()]);

    await expect(review()).resolves.toMatchObject({ data: { review: { moment: 3 } } });

    expect(reviewPractice).toHaveBeenCalledOnce();

    await elena.own(() =>
      runOwn({
        capability: dropPracticeLine,
        company: elena.company,
        sent: { position: 3, runId },
      }),
    );

    await expect(review()).resolves.toMatchObject({ data: { review: { moment: 1 } } });
  });

  it("closes what somebody left a day ago, and counts it on their day when they said enough", async () => {
    const { db: client, people, practice } = world;
    const leftAt = new Date(Date.now() - 2 * MS_PER_DAY);
    const { situationId } = practice;

    const { id: assignmentId } = foundRow(
      await client
        .insert(tables.teamsAssignments)
        .values({ kind: "situation", situationId })
        .returning(),
    );

    const leave = async (persona: "nina" | "noah" | "priya", { at, said }: Left) => {
      const personId = people[persona].id;

      const { id: workId } = foundRow(
        await client
          .insert(tables.teamsWorks)
          .values({ assignmentId, kind: "situation", personId, situationId })
          .returning(),
      );

      const runId = await as(persona).open({ workId });

      await Array.from({ length: said }).reduce<Promise<unknown>>(
        async (earlier) => [await earlier, await as(persona).talk(runId, "When do you need it?")],
        Promise.resolve(),
      );

      await db
        .update(tables.practiceRuns)
        .set({ createdAt: at, updatedAt: at })
        .where(eq(tables.practiceRuns.id, runId));

      return async () => ({
        run: foundRow(await db.query.practiceRuns.findFirst({ where: { id: runId } })),
        work: foundRow(await client.query.teamsWorks.findFirst({ where: { id: workId } })),
      });
    };

    const [enough, tooShort, justNow] = [
      await leave("nina", { at: leftAt, said: 4 }),
      await leave("noah", { at: leftAt, said: 1 }),
      await leave("priya", { at: new Date(), said: 4 }),
    ];

    await closeLeftPractice({ now: new Date() });
    const [counted, dropped, open] = [await enough(), await tooShort(), await justNow()];

    expect(counted.run).toMatchObject({ endedAt: leftAt, ending: "dropped" });

    expect(counted.work.practicedOn).toStrictEqual(
      getDateInTimeZone({ date: leftAt, timeZone: "America/New_York" }),
    );

    expect(dropped.run).toMatchObject({ endedAt: leftAt, ending: "dropped" });
    expect(dropped.work.practicedOn).toBeNull();
    expect(open.run.endedAt).toBeNull();
  });

  it("tells the work it was practiced, once, and nothing about how it went", async () => {
    const { db: client, people, practice } = world;

    const assignment = foundRow(
      await client
        .insert(tables.teamsAssignments)
        .values({ givenById: people.maya.id, kind: "situation", situationId: practice.situationId })
        .returning(),
    );

    const work = foundRow(
      await client
        .insert(tables.teamsWorks)
        .values({
          assignmentId: assignment.id,
          kind: "situation",
          personId: people.marcus.id,
          situationId: practice.situationId,
        })
        .returning(),
    );

    const marcus = as("marcus");
    const read = () => client.query.teamsWorks.findFirst({ where: { id: work.id } });

    const short = await marcus.open({ workId: work.id });
    await marcus.talk(short, "When do you need it?");
    const long = await marcus.open({ workId: work.id });
    const afterOneLine = await read();

    await marcus.talk(long, RUDE);
    await marcus.talk(long, RUDE);
    const after = await read();

    expect(afterOneLine?.practicedOn).toBeNull();
    expect(after?.practicedOn).toStrictEqual(after?.doneOn);
    expect(after).toMatchObject({ doneOn: expect.any(Date), result: null });
  });

  it("keeps how they had logged in on the device they said their last line on", async () => {
    const { userId } = world.people.elena;
    const [phone, computer] = [await openDevice(userId, "google"), await openDevice(userId, "otp")];

    const started = await phone(() =>
      runOwn({
        capability: startPractice,
        company: world.address,
        sent: {
          channel: "chat",
          isHard: false,
          situationId: world.practice.situationId,
          workId: null,
        },
      }),
    );

    const runId = started.status === "ready" ? started.data.runId : "";

    await expect(readSignIn(runId)).resolves.toBe("google");

    await computer(() =>
      hearLine({
        company: world.address,
        requestId: randomUUID(),
        runId,
        text: "When do you need it?",
      }),
    );

    await expect(readSignIn(runId)).resolves.toBe("otp");
  });

  it("sets money aside for each run, gives it back once it ends, and passes it to every model", async () => {
    const noah = as("noah");
    const runId = await noah.open();
    const run = foundRow(await db.query.practiceRuns.findFirst({ where: { id: runId } }));

    const hold = () =>
      db.query.brandHolds.findFirst({ where: { id: run.holdId ?? "" } }).then(foundRow);

    const open = await hold();

    await noah.talk(runId, RUDE);
    await noah.talk(runId, RUDE);
    const closed = await hold();

    expect(open).toMatchObject({ organizationId: world.organizationId, settledAt: null });
    expect(closed.settledAt).not.toBeNull();

    expect(vi.mocked(markPracticeLine).mock.calls[0]?.[0].analytics).toMatchObject({
      holdId: open.id,
    });
  });

  it("gives an owner with no plan one practice and the ways back into it, and nobody else", async () => {
    const alone = await makeTeamsWorld({ isPaid: false });

    const start = (persona: "nina" | "victor") =>
      alone.as(persona, () =>
        runOwn({
          capability: startPractice,
          company: alone.address,
          sent: {
            channel: "chat",
            isHard: false,
            situationId: alone.practice.situationId,
            workId: null,
          },
        }),
      );

    const practice = async () => {
      const started = await start("victor");
      const runId = started.status === "ready" ? started.data.runId : "";
      const said = { company: alone.address, requestId: randomUUID(), runId, text: "Which day?" };
      return alone.as("victor", () => hearLine(said));
    };

    await alone.db.delete(tables.practiceRuns);
    const refused = { reason: "noPlan", status: "refused" };

    await expect(start("nina")).resolves.toStrictEqual(refused);
    await expect(practice()).resolves.toMatchObject({ status: "ready" });
    await expect(practice()).resolves.toMatchObject({ status: "ready" });
    await expect(practice()).resolves.toMatchObject({ status: "ready" });
    await expect(start("victor")).resolves.toStrictEqual(refused);

    const runs = await alone.db.query.practiceRuns.findMany();

    await Promise.all(
      runs
        .filter(({ endedAt }) => endedAt !== null)
        .map(({ id: runId }) =>
          alone.as("victor", () =>
            runOwn({ capability: deletePractice, company: alone.address, sent: { runId } }),
          ),
        ),
    );

    const left = await alone.db.query.practiceLines.findMany();

    expect(new Set(left.map(({ runId }) => runId)).size).toBe(1);
    await expect(start("victor")).resolves.toStrictEqual(refused);
  });

  it("goes back to one they said nothing in, sent again or twice at once, with the person its page named", async () => {
    const alone = await makeTeamsWorld({ isPaid: false });
    const { address: company, practice } = alone;
    const { situationId } = practice;
    const victor = <T>(run: () => Promise<T>) => alone.as("victor", run);
    await alone.db.delete(tables.practiceRuns);

    const start = () =>
      victor(() =>
        runOwn({
          capability: startPractice,
          company,
          sent: { channel: "chat", isHard: false, situationId, workId: null },
        }),
      );

    const goBack = (runId: string) =>
      victor(() => runOwn({ capability: goBackInPractice, company, sent: { position: 1, runId } }));

    const nameNext = () =>
      get(alone, { as: "victor", capability: seeSituation, sent: { situationId, workId: null } });

    const before = await nameNext();
    const [first, atOnce] = await Promise.all([start(), start()]);
    const later = await start();
    const runId = first.status === "ready" ? first.data.runId : "";

    await expect(alone.db.$count(tables.practiceRuns)).resolves.toBe(1);
    expect([atOnce, later]).toStrictEqual([first, first]);
    await expect(nameNext()).resolves.toStrictEqual(before);

    await victor(() => hearLine({ company, requestId: randomUUID(), runId, text: "Which day?" }));
    const [back, again] = [await goBack(runId), await goBack(runId)];

    expect(back).toMatchObject({ status: "ready" });
    expect(again).toStrictEqual(back);
    await expect(alone.db.$count(tables.practiceRuns)).resolves.toBe(2);
    await expect(nameNext()).resolves.not.toStrictEqual(before);
  });

  it("goes over a full limit only for what still waits", async () => {
    const full = await makeTeamsWorld();
    await startPaying(full, { limit: 0.000001 });
    const { practice } = full;

    const assignment = foundRow(
      await full.db
        .insert(tables.teamsAssignments)
        .values({ kind: "situation", situationId: practice.situationId })
        .returning(),
    );

    const work = foundRow(
      await full.db
        .insert(tables.teamsWorks)
        .values({
          assignmentId: assignment.id,
          dueOn: new Date("2027-01-08"),
          kind: "situation",
          personId: full.people.carla.id,
          situationId: practice.situationId,
        })
        .returning(),
    );

    const start = (workId: string | null) =>
      full.as("carla", () =>
        runOwn({
          capability: startPractice,
          company: full.address,
          sent: { channel: "chat", isHard: false, situationId: practice.situationId, workId },
        }),
      );

    const refused = { reason: "full", status: "refused" };

    await expect(start(null)).resolves.toStrictEqual(refused);
    await expect(start(work.id)).resolves.toMatchObject({ status: "ready" });

    await full.db.update(tables.practiceRuns).set({ endedAt: new Date() });

    await full.db
      .update(tables.teamsWorks)
      .set({ practicedOn: new Date("2026-12-23") })
      .where(eq(tables.teamsWorks.id, work.id));

    await expect(start(work.id)).resolves.toStrictEqual(refused);
  });

  it("writes a company's situation once for a request, however often it's sent", async () => {
    const maker = await makeTeamsWorld();
    await startPaying(maker);

    vi.mocked(writePracticeSituation).mockResolvedValue({
      data: { page: sofaArrivedTorn.page, stop: null },
    } as Awaited<ReturnType<typeof writePracticeSituation>>);

    const requestId = randomUUID();

    const make = () =>
      maker.as("writer", () =>
        makeSituation({ company: maker.address, description: "a torn sofa", requestId }),
      );

    await Promise.all([make(), make()]);
    const again = await make();
    const drafts = await maker.db.query.teamsSituations.findMany({ where: { state: "draft" } });

    expect(writePracticeSituation).toHaveBeenCalledOnce();
    expect(again).toStrictEqual({ reason: "busy", status: "refused" });
    expect(drafts).toHaveLength(1);
  });

  it("holds for a whole test, once while it plays, and again after one that failed", async () => {
    const tested = await makeTeamsWorld();
    await startPaying(tested);
    const { situationId } = tested.practice;
    const page = { ...sofaArrivedTorn.page, offer: "The one on display, on Friday." };

    await tested.db
      .update(tables.teamsSituations)
      .set({ page, state: "draft" })
      .where(eq(tables.teamsSituations.id, situationId));

    const askTest = () =>
      tested.as("writer", () =>
        runTeamsCapability({
          capability: askSituationTest,
          company: tested.address,
          sent: { situationId },
        }),
      );

    const holds = () =>
      db.query.brandHolds.findMany({
        orderBy: { createdAt: "asc" },
        where: { organizationId: tested.organizationId },
      });

    await Promise.all([askTest(), askTest()]);
    const [first, ...others] = await holds();
    await db.transaction((tx) => settleHoldInWrite(tx, first?.id ?? ""));
    await askTest();
    const after = await holds();

    expect(others).toHaveLength(0);
    expect(first?.heldMicros).toBeGreaterThanOrEqual(400_000);
    expect(after).toHaveLength(2);
    expect(after[1]?.settledAt).toBeNull();
  });

  it("says what's hard for a team of five on a Monday, and nothing of four", async () => {
    const team = await makeTeamsWorld();
    const monday = new Date("2026-12-28T09:00:00Z");

    const topics = () => team.db.query.teamsTopics.findMany();
    const members = ["leo", "marcus", "nina", "noah", "priya", "writer"] as const;

    await team.db
      .update(tables.practiceRuns)
      .set({ endedAt: new Date("2026-12-23") })
      .where(matching.practiceRuns({ endedAt: { isNull: true } }));

    await writeTeamTopics({ now: new Date("2026-12-29T09:00:00Z") });
    const onTuesday = await topics();

    await writeTeamTopics({ now: monday });
    await writeTeamTopics({ now: monday });
    const written = await topics();

    await team.db.delete(tables.teamsTopics);

    await team.db
      .delete(tables.practiceRuns)
      .where(
        matching.practiceRuns({
          userId: { in: members.slice(0, 2).map((name) => team.people[name].userId) },
        }),
      );

    await writeTeamTopics({ now: monday });

    expect(onTuesday).toHaveLength(0);
    expect(written).toHaveLength(1);
    expect(JSON.stringify(written[0]?.topics)).toContain("Agree on a day");
    expect(JSON.stringify(written)).not.toContain(team.people.nina.userId);
    await expect(topics()).resolves.toHaveLength(0);
  });

  it("goes on to the other teams when a company is deleted meanwhile", async () => {
    const [team, deleted] = await Promise.all([makeTeamsWorld(), makeTeamsWorld()]);

    await Promise.all(
      [team, deleted].map(({ db: client }) =>
        client
          .update(tables.practiceRuns)
          .set({ endedAt: new Date("2026-12-23") })
          .where(matching.practiceRuns({ endedAt: { isNull: true } })),
      ),
    );

    await actWhileDeciding({
      act: () => writeTeamTopics({ now: new Date("2026-12-28T09:00:00Z") }),
      decide: async ({ db: client }) => {
        await client.delete(tables.practiceRuns);
        await client.delete(tables.teamsCompanies);
      },
      organizationId: deleted.organizationId,
    });

    await expect(team.db.query.teamsTopics.findMany()).resolves.toHaveLength(1);
  });

  it("leaves people the page they had while another is written, and gives them ours back at once", async () => {
    const edited = await makeTeamsWorld();
    const { db: client, people, practice } = edited;
    const { situationId } = practice;
    const { page } = sofaArrivedTorn;

    const { id: assignmentId } = foundRow(
      await client
        .insert(tables.teamsAssignments)
        .values({ kind: "situation", situationId })
        .returning(),
    );

    const { id: workId } = foundRow(
      await client
        .insert(tables.teamsWorks)
        .values({ assignmentId, kind: "situation", personId: people.noah.id, situationId })
        .returning(),
    );

    const save = (changed: Partial<typeof page>) =>
      get(edited, {
        as: "writer",
        capability: saveSituationPage,
        sent: { channels: ["phone", "chat"], page: { ...page, ...changed }, situationId },
      });

    const whatPeopleHave = () =>
      get(edited, { as: "noah", capability: seeSituation, sent: { situationId, workId } });

    const written = () =>
      get(edited, { as: "writer", capability: seeSituationPage, sent: { situationId } });

    const before = await whatPeopleHave();
    await save({ offer: "Anything they ask for.", title: "A torn sofa" });
    const [meanwhile, waiting] = [await whatPeopleHave(), await written()];
    const { open } = await get(edited, { as: "noah", capability: seeToday });
    await save({});
    const after = await written();

    expect(meanwhile).toStrictEqual(before);
    expect(open.map(({ id }) => id)).toContain(workId);

    expect(waiting).toMatchObject({
      inUse: page,
      isTested: false,
      page: { offer: "Anything they ask for.", title: "A torn sofa" },
    });

    expect(after).toMatchObject({ inUse: null, isTested: true, page });
  });

  it("gives nobody a page that never passed, however it's edited", async () => {
    const drafted = await makeTeamsWorld();
    const { db: client } = drafted;
    const page = { ...sofaArrivedTorn.page, offer: "The one on display, on Friday." };

    const { id: situationId } = foundRow(
      await client
        .insert(tables.teamsSituations)
        .values({ channels: ["chat"], language: "en", page, title: page.title })
        .returning(),
    );

    const sent = { channels: ["chat"], page: { ...page, story: "Another." }, situationId };
    await get(drafted, { as: "writer", capability: saveSituationPage, sent });
    const open = { isOpen: true, situationId };

    await expect(
      ask(drafted, { as: "writer", capability: openSituation, sent: open }),
    ).resolves.toStrictEqual({ reason: "notTested", status: "refused" });

    await expect(
      get(drafted, { as: "writer", capability: seeSituationPage, sent: { situationId } }),
    ).resolves.toMatchObject({ inUse: null, isTested: false, page: { story: "Another." } });
  });

  it("makes one of their own once, with a first name only, and none about a layoff", async () => {
    const writer = as("writer");

    vi.mocked(writePracticeSituation).mockImplementation(async ({ description }) => {
      const { page } = sofaArrivedTorn;
      const isLayoff = description.includes("fire");

      return { data: isLayoff ? { page: null, stop: "layoff" } : { page, stop: null } } as Awaited<
        ReturnType<typeof writePracticeSituation>
      >;
    });

    const make = (runId: string, description: string) =>
      writer.own(() => startOwnSituation({ company: writer.company, description, runId }));

    const runId = randomUUID();
    const layoffId = randomUUID();
    const twice = await Promise.allSettled([make(runId, "tell Diane"), make(runId, "tell Diane")]);
    const layoff = await make(layoffId, "fire Ana");
    const made = await writer.see(runId);
    const layoffRun = await db.query.practiceRuns.findFirst({ where: { id: layoffId } });

    expect(writePracticeSituation).toHaveBeenCalledTimes(2);
    expect(twice.filter(({ status }) => status === "fulfilled")).not.toHaveLength(0);
    expect(made).toMatchObject({ person: { name: "Diane" }, situationId: null });
    expect(layoff).toMatchObject({ data: { stop: "layoff" } });
    expect(layoffRun).toBeUndefined();
  });

  it("forgets what was said after 30 days, and keeps how it ended", async () => {
    const carla = as("carla");
    const runId = await carla.open();
    await carla.talk(runId, RUDE);
    await carla.talk(runId, RUDE);
    const lines = () => db.$count(tables.practiceLines, eq(tables.practiceLines.runId, runId));

    await carla.own(() => reviewRun({ company: carla.company, runId }));

    await forgetOldPractice({ now: new Date() });
    const kept = await lines();
    const before = await carla.see(runId);

    // Only this one is made old, since the clean-up goes over every company at once.
    // Its first line alone is what its review goes with.
    const createdAt = new Date(Date.now() - DAYS_AGO * MS_PER_DAY);

    await db
      .update(tables.practiceLines)
      .set({ createdAt })
      .where(matching.practiceLines({ position: 0, runId }));

    await forgetOldPractice({ now: new Date() });

    expect(kept).toBeGreaterThan(0);
    expect(before.end?.review?.title).toBeTruthy();
    await expect(lines()).resolves.toBe(kept - 1);

    await expect(carla.see(runId)).resolves.toMatchObject({
      end: {
        counts: true,
        goals: [],
        how: "fedUp",
        review: { ...before.end?.review, note: null, title: "", tryThis: "" },
      },
    });
  });

  it("starts nothing once chats are off, and lets whoever is in one finish", async () => {
    const other = await makeTeamsWorld({ isPaid: false });
    const mine = world;
    world = other;

    try {
      const carla = as("carla");

      await expect(carla.start()).resolves.toStrictEqual({ reason: "noPlan", status: "refused" });

      await startPaying(other);

      const runId = await carla.open();

      await other.db.update(tables.teamsCompanies).set({ callsOn: false, chatsOn: false });

      await expect(carla.talk(runId, "When do you need it?")).resolves.toMatchObject({
        status: "ready",
      });

      await expect(carla.start()).resolves.toStrictEqual({ reason: "off", status: "refused" });

      await expect(carla.start({ channel: "colleague" })).resolves.toMatchObject({
        status: "ready",
      });
    } finally {
      world = mine;
    }
  });
});
