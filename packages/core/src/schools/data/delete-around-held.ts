import "server-only";
import { matching, tables } from "@zoonk/db";
import { workInSchool } from "../access/work-in-school";
import { findSentAbout } from "../late/held-changes";
import { toNumberFields } from "../people/person-fields";
import { forgetFirstTests } from "./child-records";
import { forgetBoards } from "./forget-boards";
import { forgetOldHistory } from "./forget-history";
import { forgetMessages, listMessageFiles } from "./forget-messages";
import { forgetTables } from "./forget-people";
import { forgetWork } from "./forget-work";
import { type Held } from "./hold-records";
import { deleteSchoolFiles } from "./school-files";

/** A held student stays with their family and their records. Everyone else goes, as they would with the school. */
export async function deleteEveryoneBut({ ids: heldIds }: Held, schoolId: string): Promise<void> {
  const ofHeld = { childId: { in: heldIds } };

  const kept = await workInSchool(schoolId, async ({ db: client }) => {
    const adults = await client.query.guardians.findMany({ where: ofHeld });
    return [...heldIds, ...adults.map(({ adultId }) => adultId)];
  });

  const heldAndTheirs = kept ?? heldIds;
  const now = new Date();
  const rest = { alsoHeld: heldAndTheirs, now, schoolId };

  await forgetWork({ endedBefore: null, personIds: null, ...rest });
  await forgetBoards({ endedBefore: null, ...rest });
  await forgetMessages({ before: now, ...rest });

  await workInSchool(schoolId, async ({ db: client }) => {
    // A message to a whole class is another family's too, and their copy goes with what they sent back. One about
    // whoever is held stays, also when it went to an adult who isn't theirs anymore.
    const notTheirs = {
      NOT: { childIds: { arrayOverlaps: heldIds } },
      personId: { notIn: heldAndTheirs },
    };

    const deliveries = await client.query.messageDeliveries.findMany({
      columns: { answer: true, id: true },
      where: notTheirs,
    });

    await deleteSchoolFiles({
      paths: await listMessageFiles({ deliveries, messages: [], schoolId }),
      schoolId,
    });

    await client.delete(tables.messageDeliveries).where(matching.messageDeliveries(notTheirs));

    // What's left are talks and meetings about them, and what somebody sent of them too late. Whoever wrote, offered
    // or sent one stays, by name alone.
    const talks = await client.query.schoolMessages.findMany({
      columns: { aboutId: true, senderId: true },
    });

    const copies = await client.query.messageDeliveries.findMany({ columns: { personId: true } });
    const meetings = await client.query.meetingSlots.findMany({ where: ofHeld });
    const sent = await findSentAbout(client, heldIds);

    const named = [
      ...talks.flatMap(({ aboutId, senderId }) => [aboutId, senderId]),
      ...[...copies, ...sent].map(({ personId }) => personId),
      ...meetings.map(({ teacherId }) => teacherId),
    ].filter((id): id is string => id !== null && !heldAndTheirs.includes(id));

    await forgetTables(client, {
      isOld: false,
      who: { adultIds: [], goneIds: [], heldIds, ids: named, tiedIds: [] },
    });

    // What a school has to prove of whoever was there ends with the school.
    await client
      .delete(tables.enrollments)
      .where(matching.enrollments({ personId: { in: named } }));

    await client
      .update(tables.schoolPeople)
      .set({ birthDate: null, languages: [], ...toNumberFields([]) })
      .where(matching.schoolPeople({ id: { in: named } }));

    const others = { notIn: [...heldAndTheirs, ...named] };

    const gone = await client.query.schoolPeople.findMany({
      columns: { id: true },
      where: { id: others },
    });

    await forgetFirstTests(client, { ids: gone.map(({ id }) => id) });
    await client.delete(tables.recordHolds).where(matching.recordHolds({ personId: others }));
    await client.delete(tables.schoolPeople).where(matching.schoolPeople({ id: others }));
  });

  await forgetOldHistory({ before: now, ...rest });
}
