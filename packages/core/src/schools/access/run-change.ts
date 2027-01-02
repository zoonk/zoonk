import "server-only";
import { runWithAiClosed } from "@zoonk/ai/ai-lock";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { writeSchoolHistory } from "../history/write-history";
import { refuseReadOnly } from "./check-open";
import { refuseClosedYear } from "./closed-year";
import { type ChangeCapability, SchoolRefusalError } from "./define-school-capability";
import {
  type Found,
  findAllowed,
  isPastSecondStep,
  readActorName,
  toAsked,
  toGiven,
} from "./find-allowed";
import { holdGrant } from "./hold-grant";
import { findLate, holdIfLate } from "./hold-late-change";
import { type OpenedSchools, type SchoolsDb, openSchools } from "./in-schools";
import { type Asking, type SchoolReader } from "./reader";
import { claimReceipt, fillReceipt } from "./receipts";
import { runRead } from "./run-read";
import { ALREADY_SENT, NOT_FOUND, type Outcome, type SchoolAnswer } from "./school-answer";
import { getSchoolDay } from "./school-day";
import { getOwnWorkTag, getSchoolTag } from "./school-tags";

const PRACTICE_POLICY = 'row-level security policy "school_records';

type Prepared = Extract<ReturnType<ChangeCapability["prepare"]>, { status: "ready" }>;

type SavedChange = {
  outcome: Outcome;
  /** What it got going, for a change that was really made now. */
  starts?: () => void;
  tags: string[];
};

type Earlier = Awaited<ReturnType<typeof claimReceipt>>;

/** What a change that was already sent answers. Null the first time. */
function toEarlierAnswer(earlier: Earlier): Outcome | null {
  if (earlier.status === "first") {
    return null;
  }

  if (earlier.status === "done") {
    return { data: earlier.output, status: "ready" };
  }

  return earlier.status === "held" ? { status: "held" } : ALREADY_SENT;
}

/** Which reads are read again: the student's own, the school's, or none for what's gone in a moment. */
function listTags({
  capability,
  personId,
  schoolId,
}: {
  capability: ChangeCapability;
  personId: string;
  schoolId: string;
}): string[] {
  if (capability.isPassing) {
    return [];
  }

  if (capability.isOwnWork) {
    return [getOwnWorkTag(personId)];
  }

  const areas = new Set([capability.area, ...capability.alsoChanges]);

  // A report card counts the days somebody missed.
  if (areas.has("attendance")) {
    areas.add("marks");
  }

  return [...areas].map((area) => getSchoolTag({ area, schoolId }));
}

/** Neither a school whose plan is over nor a year that's closed is changed anymore. */
async function refuseWhatIsOver({
  capability,
  db,
  found: { school, target },
  prepared,
}: {
  capability: ChangeCapability;
  db: SchoolsDb;
  found: Found;
  prepared: Prepared;
}): Promise<void> {
  refuseReadOnly({ asked: toAsked(capability), capability, school, target: prepared.target });
  await refuseClosedYear({ capability, db, target });
}

async function saveChange({
  capability,
  hasStep,
  isPast,
  key,
  now,
  opened,
  prepared,
  reader,
  run,
}: {
  capability: ChangeCapability;
  /** Read only where the school decides whether it's needed. */
  hasStep: boolean;
  isPast: boolean;
  key: string | undefined;
  now: Date;
  opened: OpenedSchools;
  prepared: Prepared;
  reader: SchoolReader;
  run: Awaited<ReturnType<Prepared["load"]>>;
}): Promise<SavedChange> {
  const { db, narrow } = opened;
  const asked = toAsked(capability);
  const found = await findAllowed({ asked, db, now, reader, target: prepared.target });
  const [grant] = found?.grants ?? [];

  if (!found || !grant) {
    const { sent, target } = prepared;

    return {
      outcome: await holdIfLate({ capability, key, now, opened, reader, sent, target }),
      tags: [],
    };
  }

  if (!isPast || (!hasStep && capability.needsSecondStepIn?.(found.school))) {
    return { outcome: { status: "secondStepNeeded" }, tags: [] };
  }

  const { school, target } = found;
  const isOwn = grant.schoolId === school.id;
  const name = await readActorName({ db, personId: grant.personId });
  await narrow(school);

  const holding = { day: getSchoolDay({ now, timeZone: school.timeZone }), db, grant, target };

  // Before anything is held: closing a year waits for this change, and then changes every place in the year.
  await refuseWhatIsOver({ capability, db, found, prepared });

  // A town's role is a row of the town's, which this school's change can't touch.
  if (isOwn && !(await holdGrant(holding))) {
    return { outcome: NOT_FOUND, tags: [] };
  }

  const receipt = key && isOwn ? { key, personId: grant.personId } : null;

  const earlier = receipt
    ? await claimReceipt({
        db,
        sent: { ...receipt, capability: capability.name, sent: prepared.sent, targetId: target.id },
      })
    : { status: "first" as const };

  const answered = toEarlierAnswer(earlier);

  if (answered) {
    return { outcome: answered, tags: [] };
  }

  const given = toGiven({ area: capability.area, db, found, grant, now });
  const changed = await run(given);
  const data = capability.output.parse(changed.output);

  if (!capability.isOwnWork && !capability.isPassing) {
    await writeSchoolHistory({
      db,
      entry: {
        ...asked,
        actor: { ...given.actor, name },
        after: changed.after,
        before: changed.before,
        capability: capability.name,
        target,
      },
    });
  }

  if (receipt) {
    await fillReceipt({ db, output: data, ...receipt });
  }

  return {
    outcome: { data, status: "ready" },
    starts: () => prepared.starts({ now, output: data }),
    tags: listTags({ capability, personId: grant.personId, schoolId: school.id }),
  };
}

function toRefusal(error: unknown): Outcome {
  if (error instanceof SchoolRefusalError) {
    return { reason: error.reason, status: "refused" };
  }

  // Drizzle says which query failed, and keeps what PostgreSQL said of it as the cause.
  const cause = error instanceof Error ? error.cause : null;

  if (cause instanceof Error && cause.message.includes(PRACTICE_POLICY)) {
    return { reason: "practiceSpace", status: "refused" };
  }

  throw error;
}

/**
 * Whether this person may make this change now, with nothing made. For what has to happen before it and
 * outside it, such as storing a file: the change itself checks again. Answers with the school it would change,
 * which nobody has to say. What somebody who has just left sent may be made too: it's kept for the office.
 */
export async function checkChange({
  capability,
  reader,
  sent,
}: Asking<ChangeCapability>): Promise<SchoolAnswer<{ schoolId: string }>> {
  const prepared = capability.prepare(sent);

  if (prepared.status === "invalid") {
    return prepared;
  }

  const needed = prepared.needsSecondStep;
  const isPast = await isPastSecondStep({ capability, needed, reader });
  const read = reader.schools.map(({ id }) => id);

  const found = await openSchools({ read, writes: false }, async ({ db }) => {
    const about = { db, now: new Date(), reader, target: prepared.target };

    return (
      (await findAllowed({ ...about, asked: toAsked(capability) })) ??
      (await findLate({ ...about, capability }))
    );
  });

  if (!found) {
    return { status: "notFound" };
  }

  return isPast
    ? { data: { schoolId: found.school.id }, status: "ready" }
    : { status: "secondStepNeeded" };
}

/** A refusal because someone else was first says what's there now, so nobody has to ask again. */
async function withNow({
  outcome,
  prepared: { whenChanged },
  reader,
}: {
  outcome: Outcome;
  prepared: Prepared;
  reader: SchoolReader;
}): Promise<Outcome> {
  if (outcome.status !== "refused" || outcome.reason !== whenChanged?.reason) {
    return outcome;
  }

  const { see: capability, sent } = whenChanged;
  const now = await runRead({ capability, reader, sent });
  return now.status === "ready" ? { ...outcome, now: now.data } : outcome;
}

async function makeChange({
  capability,
  key,
  reader,
  sent,
}: Asking<ChangeCapability> & { key?: string }): Promise<Outcome> {
  const prepared = capability.prepare(sent);

  if (prepared.status === "invalid") {
    return prepared;
  }

  const isPast = await isPastSecondStep({ capability, needed: prepared.needsSecondStep, reader });

  const hasStep = capability.needsSecondStepIn
    ? await isPastSecondStep({ capability, needed: true, reader })
    : isPast;

  const run = await prepared.load();
  const now = new Date();
  const read = reader.schools.map(({ id }) => id);

  const { outcome, starts, tags } = await openSchools(
    { read, timeout: capability.timeout, writes: true },
    (opened) =>
      saveChange({ capability, hasStep, isPast, key, now, opened, prepared, reader, run }),
  ).catch(
    // oxlint-disable-next-line zoonk/no-silent-catch -- `toRefusal` throws again what isn't a refusal.
    (error: unknown): SavedChange => ({ outcome: toRefusal(error), tags: [] }),
  );

  if (tags.length > 0) {
    revalidateCacheTags(tags);
  }

  starts?.();
  return withNow({ outcome, prepared, reader });
}

/** With every way to a model closed, unless the school's own gate opens it inside. */
export function runChange(input: Parameters<typeof makeChange>[0]): Promise<Outcome> {
  return runWithAiClosed(() => makeChange(input));
}
