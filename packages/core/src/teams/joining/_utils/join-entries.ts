import "server-only";
import { type TeamsPerson, type TransactionClient, eq, tables } from "@zoonk/db";
import { matching } from "../../access/matching";
import { type SystemDb, systemDb } from "../../access/system-db";
import { giveRole } from "../../people/_utils/give-role";
import { NAMED_NOWHERE } from "../../people/_utils/named-nowhere";
import { readToday } from "../../people/_utils/read-today";
import { type OpenedStay, endStay, openStay } from "../../people/stays";
import { giveBack, readHeld } from "../../people/what-they-held";
import { countEarlier } from "../../work/count-earlier";
import { giveMissing } from "../../work/give-missing";
import { isWholeName } from "../list/person-name";
import { NO_INVITATION } from "../tokens";
import { joinDays } from "./join-days";

const ROLES = tables.teamsPeople.role.enumValues;

type Entries = { gone: TeamsPerson; kept: TeamsPerson; now: Date; organizationId: string };

/** Nobody was in a team before a yes, so what the link says counts from today. */
async function joinTeams(db: SystemDb, { gone, kept, now }: Entries): Promise<void> {
  const [teams, targets, { today }] = await Promise.all([
    db.query.teamsGroupPeople.findMany({ where: { personId: gone.id } }),
    db.query.teamsAssignmentTargets.findMany({ where: { personId: gone.id } }),
    readToday(db, now),
  ]);

  if (teams.length > 0) {
    await db
      .insert(tables.teamsGroupPeople)
      .values(
        teams.map(({ groupId, joinedOn }) => ({
          groupId,
          joinedOn: gone.approvedAt ? joinedOn : today,
          personId: kept.id,
        })),
      )
      .onConflictDoNothing();
  }

  if (targets.length > 0) {
    await db
      .insert(tables.teamsAssignmentTargets)
      .values(targets.map(({ assignmentId }) => ({ assignmentId, personId: kept.id })))
      .onConflictDoNothing();
  }
}

/**
 * The name is the one they gave themselves, unless it's only a part of one, since a record needs it whole. The invitation
 * is the one the company sent, and what the entry that stays lacks comes from the other.
 */
async function joinFacts(
  db: SystemDb,
  {
    firstDay,
    gone,
    invited,
    kept,
    userId,
  }: Entries & { firstDay: Date | null; invited: TeamsPerson; userId: string },
): Promise<void> {
  await db
    .update(tables.teamsPeople)
    .set({ ...NO_INVITATION, email: null, number: null, userId })
    .where(eq(tables.teamsPeople.id, gone.id));

  const away = kept.awayFrom ? kept : gone;
  const buddy = kept.buddyId && kept.buddyId !== gone.id ? kept : gone;

  const mine = kept.id === invited.id ? gone : kept;

  await db
    .update(tables.teamsPeople)
    .set({
      awayFrom: away.awayFrom,
      awayUntil: away.awayUntil,
      // By now the company is held, and `now` may be from before a list that was started while this waited.
      becameOneAt: new Date(),
      drawnFace: kept.drawnFace ?? gone.drawnFace,
      email: kept.email ?? gone.email,
      firstDay,
      importId: kept.importId ?? gone.importId,
      inviteDigest: invited.inviteDigest,
      inviteEndsAt: invited.inviteEndsAt,
      inviteUsedAt: invited.inviteUsedAt,
      language: kept.language ?? gone.language,
      lawGroups: [...new Set([...kept.lawGroups, ...gone.lawGroups])],
      linkId: kept.linkId ?? gone.linkId,
      name: pickName({ invited, mine }),
      number: kept.number ?? gone.number,
      place: kept.place ?? gone.place,
      userId,
      wasAlso: [...kept.wasAlso, gone.id, ...gone.wasAlso],
      ...(buddy.buddyId !== kept.id && { buddyId: buddy.buddyId, buddyUntil: buddy.buddyUntil }),
    })
    .where(eq(tables.teamsPeople.id, kept.id));
}

/** Like whoever left and joined again, one with something on its record stays behind the account. */
async function removeEmpty(db: SystemDb, personId: string): Promise<void> {
  const proofs = await db.$count(tables.teamsProofs, matching.teamsProofs({ personId }));

  if (proofs === 0) {
    await db
      .delete(tables.teamsPeople)
      .where(matching.teamsPeople({ ...NAMED_NOWHERE, id: personId, stays: false, works: false }));
  }
}

/** What somebody calls themselves, unless it's one word: a record of training needs a whole name. */
export function pickName({ invited, mine }: Record<"invited" | "mine", { name: string }>): string {
  return isWholeName(mine.name) ? mine.name : invited.name;
}

/**
 * Somebody has two entries: the one the company invited, and `mine`, which their account asked for by a link. It makes
 * one of them, under the company's lock. The invited one stays while nobody had let the other in, since it has the
 * role, the days and what was given. Once somebody did, theirs has what they've done there, so it's the one that stays.
 */
export async function joinEntries(
  tx: TransactionClient,
  {
    invited,
    mine,
    now,
    organizationId,
    userId,
  }: { invited: TeamsPerson; mine: TeamsPerson; now: Date; organizationId: string; userId: string },
): Promise<OpenedStay> {
  const db = systemDb(tx, organizationId);
  const [gone, kept] = mine.approvedAt ? [invited, mine] : [mine, invited];
  const entries = { gone, kept, now, organizationId };
  const keptPerson = { now, organizationId, personId: kept.id };

  const had = await db.query.teamsWorks.findMany({
    columns: { assignmentId: true },
    where: { personId: kept.id },
  });

  const held = await readHeld(tx, { now, organizationId, personId: gone.id });

  // Their role goes on in the other entry, so nobody stops owning the company here.
  await db
    .update(tables.teamsPeople)
    .set({ role: "learns", roleSince: null })
    .where(eq(tables.teamsPeople.id, gone.id));

  const wasIn = await db.$count(
    tables.teamsStays,
    matching.teamsStays({ personId: gone.id, toDay: { isNull: true } }),
  );

  await endStay(tx, { now, organizationId, personId: gone.id });
  const theirs = await held.finish();

  const { today } = await readToday(db, now);
  // Whoever is in already stays in, whatever first day the other entry still waits for.
  const isAhead = wasIn > 0 && kept.firstDay !== null && kept.firstDay > today;
  const firstDay = isAhead ? gone.firstDay : (kept.firstDay ?? gone.firstDay);

  await joinFacts(db, { ...entries, firstDay, invited, userId });
  await joinTeams(db, entries);

  const role = ROLES.indexOf(gone.role) > ROLES.indexOf(kept.role) ? gone.role : kept.role;

  if (role !== kept.role) {
    await giveRole(db, { now, personId: kept.id, role });
  }

  const opened = await openStay(tx, { ...keptPerson, hasPlace: wasIn > 0 });
  await joinDays(tx, { goneId: gone.id, keptId: kept.id, now, organizationId });
  await countEarlier(tx, { ...keptPerson, userId });
  await giveMissing(tx, { now, organizationId, personIds: [kept.id] });

  const hadOf = new Set(had.map(({ assignmentId }) => assignmentId));

  await giveBack(tx, {
    held: {
      ...theirs,
      buddyOf: theirs.buddyOf.filter(({ id }) => id !== kept.id),
      // A day somebody chose for the entry that stays is still theirs.
      works: theirs.works.filter(({ assignmentId }) => !hadOf.has(assignmentId)),
    },
    organizationId,
    personId: kept.id,
  });

  // A last day somebody set ahead stands. Whoever owns the company has none that nobody gave them as its owner.
  const { leavesOn } = [kept, gone].find((entry) => entry.role === "owns") ?? {
    leavesOn: kept.leavesOn ?? gone.leavesOn,
  };

  await db.update(tables.teamsPeople).set({ leavesOn }).where(eq(tables.teamsPeople.id, kept.id));

  await removeEmpty(db, gone.id);
  return opened;
}
