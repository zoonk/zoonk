import { type Roll } from "@zoonk/core/schools/attendance/see-roll";
import { type TakeAttendance } from "@zoonk/core/schools/attendance/take-attendance";
import { postToApp } from "@zoonk/learner-web/lib/http/post-to-app";
import { safeAsync } from "@zoonk/utils/error";
import { logWarning } from "@zoonk/utils/logger";
import { forget, forgetEverything, keep, readKept } from "./kept-store";

type Marks = TakeAttendance["marks"];

/** A class's attendance on its way to the school. It leaves here only once the school has it. */
export type WaitingRoll = {
  className: string;
  codes: Roll["codes"];
  /** What this phone said about the same class before, which nobody has to be asked about. */
  earlier: Marks[];
  here: number;
  input: TakeAttendance;
  key: string;
  languages: string[];
  names: Record<string, string>;
  of: number;
  /** What someone else saved meanwhile, when it says something different about a student. */
  theirs: (Pick<Roll, "revision" | "takenBy"> & { marks: Marks }) | null;
  /** Whether a try didn't get through, so it's only on this phone for now. */
  tried: boolean;
};

/** What the school just said yes to, for a page still drawn from before. */
export type SettledRoll = Pick<WaitingRoll, "here" | "of"> &
  Pick<TakeAttendance, "classId" | "day" | "marks" | "slot"> & { revision: number };

type Answer = {
  data?: Pick<SettledRoll, "here" | "marks" | "of" | "revision">;
  reason?: string;
  status: string;
};

type Rolls = { settled: readonly SettledRoll[]; waiting: readonly WaitingRoll[] };

const PREFIX = "roll:";
const LOCK = "zoonk-schools-waiting-rolls";

export const NO_ROLLS: Rolls = { settled: [], waiting: [] };

let rolls = NO_ROLLS;
const listeners = new Set<() => void>();

export function getPhoneRolls(): Rolls {
  return rolls;
}

export function subscribeToPhoneRolls(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function show(next: Partial<Rolls>) {
  rolls = { ...rolls, ...next };
  listeners.forEach((listener) => listener());
}

type RollPlace = Pick<TakeAttendance, "classId" | "day" | "slot">;

export function isSameRoll(a: RollPlace, b: RollPlace): boolean {
  return a.classId === b.classId && a.day === b.day && a.slot === b.slot;
}

function getName({ classId, day, slot }: RollPlace): string {
  return `${PREFIX}${classId}:${day}:${slot}`;
}

/** A phone that can't keep it, such as a private window, still sends it from memory. */
async function putRoll(roll: WaitingRoll): Promise<void> {
  show({ waiting: [...rolls.waiting.filter(({ input }) => !isSameRoll(input, roll.input)), roll] });

  const { error } = await safeAsync(() => keep(getName(roll.input), roll));

  if (error) {
    logWarning("Attendance is only in this page's memory:", error);
  }
}

async function dropRoll({ input, key }: WaitingRoll): Promise<void> {
  // One said again while the last was on its way stays.
  if (rolls.waiting.some((roll) => isSameRoll(roll.input, input) && roll.key !== key)) {
    return;
  }

  show({ waiting: rolls.waiting.filter((roll) => roll.key !== key) });
  const { error } = await safeAsync(() => forget(getName(input)));

  if (error) {
    logWarning("Attendance that's been sent stays on this phone until it expires:", error);
  }
}

/**
 * Reads what an earlier visit of the same person left on this phone. What somebody else took waits, sealed,
 * for them to come back or for its two days to pass.
 */
export async function loadWaitingRolls(personIds: readonly string[]): Promise<void> {
  const { data: kept, error } = await safeAsync(() => readKept(PREFIX));

  if (error) {
    logWarning("This phone couldn't read what it kept:", error);
  }

  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Only `putRoll` writes under this prefix.
  const every = (kept ?? []).map(({ value }) => value as WaitingRoll);
  const left = every.filter(({ input }) => personIds.includes(input.by));

  show({
    waiting: [
      ...left.filter(({ input }) => !rolls.waiting.some((roll) => isSameRoll(roll.input, input))),
      ...rolls.waiting,
    ],
  });
}

function toKey(marks: Marks): string {
  return JSON.stringify(
    marks.map(({ code, enrollmentId }) => `${enrollmentId}:${code}`).toSorted(),
  );
}

async function readRoll({ classId, day, slot }: RollPlace): Promise<Roll | null> {
  const query = new URLSearchParams({ classId, day, slot: String(slot) });

  const { data, error } = await safeAsync(async () => {
    const response = await fetch(`/api/attendance?${query.toString()}`);
    const answer: unknown = response.ok ? await response.json() : null;
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The app's own route answers with this shape.
    return answer as { data?: Roll; status: string } | null;
  });

  if (error) {
    logWarning("The class's saved attendance didn't get here, so it's asked for again:", error);
  }

  return data?.data ?? null;
}

export function listMarks({ students }: Pick<Roll, "students">): Marks {
  return students.flatMap(({ code, enrollmentId }) => (code ? [{ code, enrollmentId }] : []));
}

/** On top of what's saved now, as a new change of its own. */
function sayAgain(roll: WaitingRoll, marks: Marks): WaitingRoll {
  const { theirs } = roll;

  return {
    ...roll,
    earlier: [...roll.earlier, roll.input.marks],
    input: {
      ...roll.input,
      marks,
      seen: theirs ? { marks: theirs.marks, revision: theirs.revision } : roll.input.seen,
    },
    key: crypto.randomUUID(),
    theirs: null,
  };
}

/**
 * Someone changed the same class meanwhile. What this same phone said earlier isn't someone else's word,
 * so only a real disagreement stops here and asks.
 */
async function meetTheirs(roll: WaitingRoll): Promise<void> {
  const saved = await readRoll(roll.input);

  if (!saved) {
    return;
  }

  const marks = listMarks(saved);
  const next = { ...roll, theirs: { marks, revision: saved.revision, takenBy: saved.takenBy } };
  const isOwn = roll.earlier.some((mine) => toKey(mine) === toKey(marks));

  await putRoll(isOwn ? sayAgain(next, roll.input.marks) : next);
}

/** What the school did with one: nothing yet when it never got there. */
async function sendRoll(roll: WaitingRoll): Promise<"done" | "refused" | "waiting"> {
  const answer = await postToApp<Answer>({
    body: { input: roll.input, key: roll.key },
    path: "/api/attendance",
  });

  if (!answer || answer.status === "signedOut") {
    if (rolls.waiting.includes(roll)) {
      await putRoll({ ...roll, tried: true });
    }

    return "waiting";
  }

  if (answer.status === "refused" && answer.reason === "changed") {
    await meetTheirs(roll);
    return "waiting";
  }

  if (answer.reason === "otherPerson" || answer.status === "notFound") {
    // Somebody else may have signed in on this phone. It stays sealed here for whoever took it.
    show({ waiting: rolls.waiting.filter(({ key }) => key !== roll.key) });
    return answer.status === "notFound" ? "refused" : "waiting";
  }

  if (answer.status === "ready" && answer.data) {
    const { classId, day, slot } = roll.input;

    show({
      settled: [
        ...rolls.settled.filter((one) => !isSameRoll(one, roll.input)),
        { ...answer.data, classId, day, slot },
      ],
    });
  }

  await dropRoll(roll);
  return answer.status === "refused" || answer.status === "invalid" ? "refused" : "done";
}

/** Sends what waits, one class at a time and one tab at a time. Names the ones the school turned down. */
export async function sendWaitingRolls(): Promise<string[]> {
  if (rolls.waiting.length === 0) {
    return [];
  }

  return navigator.locks.request(LOCK, async () => {
    const refused: string[] = [];

    for (const roll of rolls.waiting) {
      // What was drawn from the list may have been said again since.
      if (roll.theirs === null && rolls.waiting.includes(roll)) {
        // oxlint-disable-next-line no-await-in-loop -- A slow line carries one at a time.
        const outcome = await sendRoll(roll);

        if (outcome === "refused") {
          refused.push(roll.className);
        }
      }
    }

    return refused;
  });
}

/** Keeps a class's attendance on this phone first, then sends it. */
export async function saveRoll(roll: WaitingRoll): Promise<string[]> {
  const before = rolls.waiting.find(({ input }) => isSameRoll(input, roll.input));

  await putRoll(
    before
      ? { ...roll, earlier: [...before.earlier, before.input.marks], tried: before.tried }
      : roll,
  );

  return sendWaitingRolls();
}

/** The person's answer to a disagreement, sent as their last word on what's saved now. */
export async function answerTheirs(roll: WaitingRoll, marks: Marks): Promise<string[]> {
  await putRoll(sayAgain(roll, marks));
  return sendWaitingRolls();
}

/** The classes that would be lost if this phone forgot everything now. */
export function listWaitingClasses(): string[] {
  return rolls.waiting.map(({ className }) => className);
}

/** For signing out: nothing of this person stays, here or on the page. */
export async function forgetPerson(): Promise<void> {
  show(NO_ROLLS);
  const { error } = await safeAsync(forgetEverything);

  if (error) {
    logWarning("This phone kept what it had, for two days at most:", error);
  }
}
