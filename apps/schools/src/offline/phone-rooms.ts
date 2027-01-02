import { type RoomMove, type RoomRun, listToSave, moveRun } from "@/lib/room/room-run";
import { type RoomToAsk } from "@zoonk/core/schools/room/get-room";
import { type SaveRoom } from "@zoonk/core/schools/room/save-room";
import { postToApp } from "@zoonk/learner-web/lib/http/post-to-app";
import { safeAsync } from "@zoonk/utils/error";
import { logWarning } from "@zoonk/utils/logger";
import { forget, keep, readKept } from "./kept-store";

/** A class being asked, or asked and not all with the school yet. */
export type PhoneRoom = { room: RoomToAsk; run: RoomRun };

const PREFIX = "room:";
const READY_PREFIX = "ready-room:";
const LOCK = "zoonk-schools-waiting-rooms";
/** After a call or a locked screen it goes on where it was. The class's next hour starts anew. */
const GOES_ON_MS = 3_600_000;

let rooms: readonly PhoneRoom[] = [];
const listeners = new Set<() => void>();

export function getPhoneRooms(): readonly PhoneRoom[] {
  return rooms;
}

export function subscribeToPhoneRooms(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function show(next: readonly PhoneRoom[]) {
  rooms = next;
  listeners.forEach((listener) => listener());
}

/** Read first, so what's on the screen never waits for the disk. A phone that can't keep it goes on from memory. */
export function putRoom(phone: PhoneRoom): void {
  show([...rooms.filter(({ run }) => run.id !== phone.run.id), phone]);

  const value = { room: toKept(phone.room), run: phone.run } satisfies PhoneRoom;

  void safeAsync(() =>
    keep({ isUnsent: hasWaiting(phone), name: `${PREFIX}${phone.run.id}`, value }),
  ).then(({ error }) => {
    if (error) {
      logWarning("What the class answered is only in this page's memory:", error);
    }
  });
}

/** The school has it all, so nothing of it stays on this phone. The page that's open still shows it. */
async function forgetRoom({ run }: PhoneRoom): Promise<void> {
  const { error } = await safeAsync(() => forget(`${PREFIX}${run.id}`));

  if (error) {
    logWarning("Answers that were sent stay on this phone until they expire:", error);
  }
}

export function moveRoom(runId: string, move: RoomMove): void {
  const phone = rooms.find(({ run }) => run.id === runId);

  if (phone?.room.set) {
    const { room, run } = phone;
    const next = moveRun({ move, now: Date.now(), run, set: phone.room.set });

    // A card read again says nothing new, six times a second.
    if (move.kind !== "answer" || next.asked.at(-1) !== run.asked.at(-1)) {
      putRoom({ room, run: next });
    }
  }
}

/** Reads what an earlier visit of the same person left on this phone. Somebody else's waits, sealed, for them. */
export async function loadPhoneRooms(personIds: readonly string[]): Promise<void> {
  const { data: kept, error } = await safeAsync(() => readKept(PREFIX));

  if (error) {
    logWarning("This phone couldn't read what it kept of a class:", error);
  }

  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Only `putRoom` writes under this prefix.
  const every = (kept ?? []).map(({ value }) => value as PhoneRoom);
  const own = every.filter(({ room }) => personIds.includes(room.seenBy));
  show([...own.filter(({ run }) => !rooms.some((one) => one.run.id === run.id)), ...rooms]);
}

/**
 * Whether what a teacher opens is what a run was asking: the same test, the same planned class's check, or else the
 * same class and subject that day.
 */
function isOfRoom(run: RoomToAsk, opened: RoomToAsk): boolean {
  const { classSubjectId, day, set, skills } = opened;
  const isPlanned = set !== null && !skills.some(({ id }) => id === set.skillId);

  return isPlanned
    ? run.set?.skillId === set.skillId
    : !run.set?.testId && run.classSubjectId === classSubjectId && run.day === day;
}

const goesOn = ({ run }: PhoneRoom, now: number) => !run.isOver && now - run.movedAt < GOES_ON_MS;

/** What a teacher was in the middle of asking, when they open the same again. */
export function findOpenRoom({
  now,
  opened,
}: {
  now: number;
  opened: RoomToAsk;
}): PhoneRoom | null {
  return rooms.findLast((phone) => isOfRoom(phone.room, opened) && goesOn(phone, now)) ?? null;
}

/** A test a class was answering with cards. With no signal that's all this phone has of it. */
export async function readOpenTest({
  now,
  personIds,
  testId,
}: {
  now: number;
  personIds: readonly string[];
  testId: string;
}): Promise<RoomToAsk | null> {
  await loadPhoneRooms(personIds);

  const phone = rooms.findLast((one) => one.room.set?.testId === testId && goesOn(one, now));
  return phone?.room ?? null;
}

function toInput({ room, run }: PhoneRoom): SaveRoom {
  return {
    asked: listToSave(run),
    by: room.seenBy,
    classSubjectId: room.classSubjectId,
    day: room.day,
    roomId: run.id,
    sealed: run.sealed,
    teams: run.teams,
  };
}

type Answer = { data?: { questionIds: string[] }; reason?: string; status: string };

/** What the school did with one: nothing yet when it never got there. */
async function sendRoom(phone: PhoneRoom): Promise<"done" | "refused" | "waiting"> {
  const input = toInput(phone);

  const answer = await postToApp<Answer>({
    // What's asked grows between two sends, so each is a change of its own. The answers' ids keep them from counting twice.
    body: { change: "saveRoom", input, key: crypto.randomUUID() },
    path: "/api/room",
  });

  // Somebody else signed in on this phone. It stays for whoever asked the class.
  if (!answer || answer.status === "signedOut" || answer.reason === "otherPerson") {
    return "waiting";
  }

  moveRoom(phone.run.id, {
    kind: "saved",
    questionIds: input.asked.map(({ questionId }) => questionId),
  });

  return answer.status === "ready" || answer.status === "held" ? "done" : "refused";
}

function hasWaiting({ run }: PhoneRoom): boolean {
  return listToSave(run).length > 0;
}

/** Sends every question that's over, one class at a time and one tab at a time. Names the ones turned down. */
export async function sendWaitingRooms(): Promise<string[]> {
  if (!rooms.some((phone) => hasWaiting(phone))) {
    return [];
  }

  return navigator.locks.request(LOCK, async () => {
    const refused: string[] = [];

    for (const { run } of rooms) {
      const phone = rooms.find((one) => one.run.id === run.id);

      if (phone && hasWaiting(phone)) {
        // oxlint-disable-next-line no-await-in-loop -- A slow line carries one at a time.
        const outcome = await sendRoom(phone);

        if (outcome === "refused") {
          refused.push(phone.room.className);
        }
      }
    }

    await Promise.all(rooms.filter((phone) => isDone(phone)).map((phone) => forgetRoom(phone)));
    return refused;
  });
}

function isDone(phone: PhoneRoom): boolean {
  const isOld = Date.now() - phone.run.movedAt > GOES_ON_MS;
  return (phone.run.isOver || isOld) && !hasWaiting(phone);
}

/** The classes whose answers would be lost if this phone forgot everything now. */
export function listWaitingRooms(): string[] {
  return rooms.filter((phone) => hasWaiting(phone)).map(({ room }) => room.className);
}

/** `day` is the one it's kept on. */
type Meeting = { classId: string; classSubjectId: string; day: string };

function getReadyName({ classId, classSubjectId }: Omit<Meeting, "day">): string {
  return `${READY_PREFIX}${classId}:${classSubjectId}`;
}

/** First names only, as everything this phone keeps for a class. */
function toKept(room: RoomToAsk): RoomToAsk {
  return {
    ...room,
    students: room.students.map((student) => ({
      ...student,
      name: { ...student.name, full: student.name.kept, short: student.name.kept },
    })),
  };
}

async function keepRoomReady(room: RoomToAsk): Promise<void> {
  const { error } = await safeAsync(() => keep({ name: getReadyName(room), value: toKept(room) }));

  if (error) {
    logWarning("This class can't be asked with no signal:", error);
  }
}

async function readReadyRooms(): Promise<RoomToAsk[]> {
  const { data, error } = await safeAsync(() => readKept(READY_PREFIX));

  if (error) {
    logWarning("This phone couldn't read the questions it kept:", error);
  }

  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Only `keepRoomReady` writes under this prefix.
  return (data ?? []).map(({ value }) => value as RoomToAsk);
}

/**
 * The questions this phone has for a class with no signal. What the class says counts for the day it's asked, and
 * whoever was away when the phone read them may be back.
 */
export async function readReadyRoom({
  classId,
  classSubjectId,
  personIds,
  today,
}: {
  classId: string;
  /** Null for whichever it has. */
  classSubjectId: string | null;
  personIds: readonly string[];
  today: string;
}): Promise<RoomToAsk | null> {
  const ready = await readReadyRooms();

  const room = ready.find(
    (one) =>
      one.classId === classId &&
      [null, one.classSubjectId].includes(classSubjectId) &&
      personIds.includes(one.seenBy),
  );

  if (!room || room.day === today) {
    return room ?? null;
  }

  return {
    ...room,
    day: today,
    students: room.students.map((student) => ({ ...student, isAway: false })),
  };
}

/** Gets classes ready once a day, so a room with no signal has questions to ask. */
export async function keepRooms(meetings: readonly Meeting[]): Promise<void> {
  const ready = await readReadyRooms();

  const missing = new Map(
    meetings.flatMap((meeting) =>
      ready.some(
        (room) =>
          room.classId === meeting.classId &&
          room.classSubjectId === meeting.classSubjectId &&
          room.day === meeting.day,
      )
        ? []
        : [[getReadyName(meeting), meeting] as const],
    ),
  );

  for (const { classId, classSubjectId } of missing.values()) {
    // oxlint-disable-next-line no-await-in-loop -- Behind everything else on a slow line, one at a time.
    const { data: answer, error } = await safeAsync(async () => {
      const query = new URLSearchParams({ class: classId, subject: classSubjectId });
      const response = await fetch(`/api/room?${query.toString()}`, { priority: "low" });
      // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The app's own route answers with this shape.
      return (response.ok ? await response.json() : null) as { data?: RoomToAsk | null } | null;
    });

    if (error) {
      return;
    }

    if (answer?.data) {
      // oxlint-disable-next-line no-await-in-loop -- The same.
      await keepRoomReady(answer.data);
    }
  }
}
