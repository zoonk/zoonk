import { beforeEach, describe, expect, it, vi } from "vitest";
import { type WaitingRoll } from "./waiting-rolls";

const disk = vi.hoisted(() => new Map<string, unknown>());

vi.mock("./kept-store", () => ({
  forget: async (name: string) => disk.delete(name),
  forgetEverything: async () => disk.clear(),
  keep: async (name: string, value: unknown) => disk.set(name, value),
  readKept: async () => [...disk].map(([name, value]) => ({ name, value })),
}));

type Posted = { input: WaitingRoll["input"]; key: string };

const AVA = "ava";
const DAY = "2026-09-08";

function makeRoll(key: string, code: string): WaitingRoll {
  return {
    className: "6A",
    codes: [],
    here: 1,
    input: {
      by: "teacher",
      classId: "6a",
      classSubjectId: null,
      day: DAY,
      marks: [{ code, enrollmentId: AVA }],
      seen: { marks: [], revision: 0, students: [AVA] },
      slot: 1,
      takenAt: `${DAY}T13:00:00.000Z`,
    },
    key,
    languages: ["en"],
    names: { [AVA]: "Ava" },
    of: 2,
    theirs: null,
    tried: false,
    unseen: [],
  };
}

const theirs = {
  now: { revision: 1, students: [{ code: "excused", enrollmentId: AVA }], takenBy: "Olga Rossi" },
  reason: "changed",
  status: "refused",
};

const load = () => import("./waiting-rolls");

describe("attendance waiting on a phone", () => {
  let posted: Posted[];
  /** What the school answers to each save, in order. Null when the line drops. */
  let answers: (Promise<unknown> | null)[];

  beforeEach(() => {
    vi.resetModules();
    disk.clear();
    posted = [];
    answers = [];
    let last: Promise<unknown> = Promise.resolve();

    vi.stubGlobal("navigator", {
      locks: {
        request: (_name: string, run: () => Promise<unknown>) => {
          last = last.then(run);
          return last;
        },
      },
    });

    vi.stubGlobal("fetch", async (_path: string, { body }: { body: string }) => {
      posted.push(JSON.parse(body));
      const answer = answers.shift();

      if (!answer) {
        throw new Error("No signal");
      }

      return Response.json(await answer);
    });
  });

  it("keeps a teacher's newer word when an older save is answered late", async () => {
    const { getPhoneRolls, saveRoll } = await load();
    const first = Promise.withResolvers<unknown>();
    answers = [first.promise, null];

    const old = saveRoll(makeRoll("first", "unexcused"));
    await vi.waitFor(() => expect(posted).toHaveLength(1));
    const correction = saveRoll(makeRoll("second", "tardy"));
    first.resolve(theirs);
    await Promise.all([old, correction]);

    const [waiting] = getPhoneRolls().waiting;

    expect(waiting).toMatchObject({ input: { marks: [{ code: "tardy" }] }, key: "second" });
    expect([...disk.values()]).toMatchObject([{ key: "second" }]);
  });

  it("asks the teacher about somebody else's word, and tells the school which saves were its own", async () => {
    const { getPhoneRolls, saveRoll } = await load();
    answers = [null, Promise.resolve(theirs)];

    await saveRoll(makeRoll("first", "excused"));
    await saveRoll(makeRoll("second", "tardy"));

    expect(posted.at(-1)).toMatchObject({ input: { earlier: ["first"] }, key: "second" });
    expect(getPhoneRolls().waiting).toMatchObject([{ theirs: { takenBy: "Olga Rossi" } }]);
  });

  it("asks by name about a child who wasn't on the screen, and sends them with the answer", async () => {
    const { answerRoll, getPhoneRolls, saveRoll } = await load();
    const unseen = [{ enrollmentId: "lee", name: "Lee" }];

    const saved = {
      here: 0,
      marks: [{ code: "unexcused", enrollmentId: AVA }],
      of: 1,
      revision: 1,
    };

    answers = [
      Promise.resolve({ data: { ...saved, unseen }, status: "ready" }),
      Promise.resolve({ data: { ...saved, of: 2, revision: 2, unseen: [] }, status: "ready" }),
    ];

    await saveRoll(makeRoll("first", "unexcused"));
    const [asked] = getPhoneRolls().waiting;

    expect(asked).toMatchObject({ unseen });

    if (asked) {
      await answerRoll(asked, saved.marks);
    }

    expect(posted.at(-1)?.input.seen).toStrictEqual({
      marks: saved.marks,
      revision: 1,
      students: [AVA, "lee"],
    });

    expect(getPhoneRolls().waiting).toStrictEqual([]);
    expect(disk.size).toBe(0);
  });
});
