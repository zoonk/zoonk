import { text } from "node:stream/consumers";
import { closeDatabase, foundRow, tables } from "@zoonk/db";
import { workInSchool } from "../src/schools/access/work-in-school";
import { makeInvitations } from "../src/schools/invitations/make-invitations";
import { getInvitationUrl } from "../src/schools/invitations/send-invitations";

export type InvitedTeacher = {
  /** The address of the schools app. */
  app: string;
  classId: string;
  email: string;
  familyName: string;
  givenName: string;
  language: string;
  schoolId: string;
};

/**
 * Adds a teacher of one class and answers with the address in the email that invites them, for the browser suites,
 * which run outside core's server code and send nothing.
 */
async function write(teacher: InvitedTeacher) {
  const { app, classId, email, familyName, givenName, language, schoolId } = teacher;

  const [invited] =
    (await workInSchool(schoolId, async ({ db: client }) => {
      const { id } = foundRow(
        await client
          .insert(tables.schoolPeople)
          .values({ familyName, givenName, searchName: `${givenName} ${familyName}`.toLowerCase() })
          .returning({ id: tables.schoolPeople.id }),
      );

      await client
        .insert(tables.schoolRoles)
        .values({ classId, personId: id, reach: "schoolClass", role: "teacher" });

      return makeInvitations({
        db: client,
        isNew: false,
        now: new Date(),
        people: [{ email, id, name: `${givenName} ${familyName}`, roles: ["teacher"] }],
      });
    })) ?? [];

  return getInvitationUrl({ app, email, language, link: foundRow(invited).link });
}

// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- The suite's own helper wrote it.
const address = await write(JSON.parse(await text(process.stdin)) as InvitedTeacher);
process.stdout.write(address);
await closeDatabase();
