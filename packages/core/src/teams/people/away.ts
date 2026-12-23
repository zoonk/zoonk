import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { systemDb } from "../access/system-db";
import { addDays, daysBetween, latest } from "../work/_utils/days";
import { lockPeople } from "../work/_utils/lock-people";
import { giveMissing } from "../work/give-missing";

/**
 * Somebody is back from leave: the days they were away are added to what was open, and they get what was given
 * meanwhile. Called when somebody says so, and on the day it was set for. False when they weren't away.
 */
export async function comeBack(
  tx: TransactionClient,
  { now, organizationId, personId }: { now: Date; organizationId: string; personId: string },
): Promise<boolean> {
  await lockPeople(tx, { organizationId, personIds: [personId] });

  const db = systemDb(tx, organizationId);

  const [person, company] = await Promise.all([
    db.teamsPerson.findFirst({
      include: { works: { where: { doneOn: null, dueOn: { not: null } } } },
      where: { id: personId, leftOn: null },
    }),
    db.teamsCompany.findFirstOrThrow({ select: { timeZone: true } }),
  ]);

  const today = getDateInTimeZone({ date: now, timeZone: company.timeZone });

  if (!person?.awayFrom || person.awayFrom > today) {
    return false;
  }

  const { awayFrom, works } = person;

  await Promise.all(
    works.map(async ({ createdAt, dueOn, id }) => {
      const givenOn = getDateInTimeZone({ date: createdAt, timeZone: company.timeZone });
      const missed = Math.max(0, daysBetween(latest(awayFrom, givenOn), today));

      if (dueOn && dueOn >= awayFrom) {
        await db.teamsWork.updateMany({ data: { dueOn: addDays(dueOn, missed) }, where: { id } });
      }
    }),
  );

  await db.teamsPerson.updateMany({
    data: { awayFrom: null, awayUntil: null },
    where: { id: personId },
  });

  await giveMissing(tx, { now, organizationId, personIds: [personId], returned: { awayFrom } });
  return true;
}
