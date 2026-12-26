import "server-only";
import { type Absence } from "@zoonk/db";
import { type SchoolsDb } from "../access/in-schools";
import { getRoleAccess } from "../access/roles";
import { type SchoolFacts } from "../access/school-facts";
import { workInSchool } from "../access/work-in-school";
import { getFullName } from "../day/shown-name";
import { type TakenWork, delaySchoolWork, finishSchoolWork } from "../due/school-due";
import { liveRole } from "../roles/role-rules";
import { readCase, readStory } from "./absence-story";
import { addToCase, holdAbsence } from "./hold-absence";
import { planAlarm } from "./plan-alarm";
import { ALARM_WORK, WORDS_WORK } from "./settle-absence";

export type AlarmTeam = {
  /** Those with no way in here yet, whom nothing of ours reaches. */
  away: { id: string; name: string }[];
  first: { id: string; name: string }[];
  others: { id: string; name: string }[];
};

const toList = (people: ReadonlyMap<string, string>) =>
  [...people].map(([id, name]) => ({ id, name }));

/**
 * Who answers for a child the school can't place: whoever keeps the families' phones first, then everyone
 * else who sees the whole school's attendance. Only people we can write to count, so nobody waits on somebody who
 * never signed in: with none of the first to reach, everyone hears at once. It comes from what each role may do, so no school sets it up
 * and nobody finds out on the day that it was empty.
 */
export async function listAlarmTeam({
  db,
  now,
  school,
}: {
  db: SchoolsDb;
  now: Date;
  school: Pick<SchoolFacts, "settings">;
}): Promise<AlarmTeam> {
  const roles = await db.query.schoolRoles.findMany({
    orderBy: { startsAt: "asc" },
    where: { ...liveRole(now), reach: "school" },
    with: {
      person: { with: { logins: { columns: { id: true }, limit: 1, orderBy: { id: "asc" } } } },
    },
  });

  const team = roles
    .map(({ person, role }) => ({
      access: getRoleAccess({ role, roles: school.settings.roles }),
      id: person.id,
      isReached: person.logins.length > 0,
      name: getFullName(person),
    }))
    .filter(({ access }) => access.attendance !== undefined);

  const isFirst = ({ access }: (typeof team)[number]) =>
    access.contacts === "change" && access.roles === undefined;

  const reached = team.filter(({ isReached }) => isReached);
  const first = new Map(reached.filter((one) => isFirst(one)).map(({ id, name }) => [id, name]));

  const others = new Map(
    reached.filter(({ id }) => !first.has(id)).map(({ id, name }) => [id, name] as const),
  );

  const away = new Map(
    team.filter(({ isReached }) => !isReached).map(({ id, name }) => [id, name] as const),
  );

  return { away: toList(away), first: toList(first), others: toList(others) };
}

type Told = { personId: string; schoolId: string };
type AboutAbsence = Pick<TakenWork, "rowId" | "schoolId">;

/** Picks who hears about an absence while it's held. Ids alone come out. */
async function pickWhoHears(
  { rowId, schoolId }: AboutAbsence,
  pick: (held: {
    absence: Absence | null;
    db: SchoolsDb;
    now: Date;
    school: SchoolFacts;
  }) => Promise<string[]>,
): Promise<Told[]> {
  const told = await workInSchool(schoolId, async ({ db, school }) => {
    const now = new Date();
    return pick({ absence: await holdAbsence(db, rowId), db, now, school });
  });

  return (told ?? []).map((personId) => ({ personId, schoolId }));
}

/** Writes down who hears now, before anything is sent, and when to look again. */
export function planAlarmToTell(work: AboutAbsence): Promise<Told[]> {
  const { rowId } = work;

  return pickWhoHears(work, async ({ absence, db, now, school }) => {
    if (absence?.state !== "alarm" || readCase(absence).isForgotten) {
      await finishSchoolWork(db, { kind: ALARM_WORK, rowId });
      return [];
    }

    const { first, others } = await listAlarmTeam({ db, now, school });
    const story = readStory(absence.story);

    const { nextAt, tell } = planAlarm({
      first: first.map(({ id }) => id),
      now,
      others: others.map(({ id }) => id),
      story,
    });

    if (tell.length > 0) {
      const steps = tell.map((personId) => ({ at: now, personId, step: "told" as const }));
      await addToCase(db, { absence, steps });
    }

    await delaySchoolWork(db, { dueAt: nextAt, kind: ALARM_WORK, rowId });
    return tell;
  });
}

/**
 * A family said something without a tap, which may be "she's ill" or "I don't know where she is". The first who
 * answer for the school hear once that there's something to read, and nothing rings.
 */
export function planWordsToTell(work: AboutAbsence): Promise<Told[]> {
  const { rowId } = work;

  return pickWhoHears(work, async ({ absence, db, now, school }) => {
    const isOwed = await finishSchoolWork(db, { kind: WORDS_WORK, rowId });

    // Settled meanwhile, or an alarm by now, which tells them itself.
    if (!isOwed || !absence || absence.state === "alarm" || absence.state === "closed") {
      return [];
    }

    const { first, others } = await listAlarmTeam({ db, now, school });
    const tell = (first.length > 0 ? first : others).map(({ id }) => id);
    const steps = tell.map((personId) => ({ at: now, personId, step: "told" as const }));

    await addToCase(db, { absence, steps });

    return tell;
  });
}
