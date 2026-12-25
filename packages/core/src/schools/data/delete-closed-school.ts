import "server-only";
import { sendSchoolDeleted, sendSchoolDeletionNotice } from "@zoonk/auth/school-emails";
import { type Filter, db, eq, foundRow, matching, sql, tables } from "@zoonk/db";
import { closedSchoolModels } from "@zoonk/db/school-models";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { DEFAULT_LOCALE } from "@zoonk/utils/locale";
import { reportFailure } from "@zoonk/utils/logger";
import { lockPlanDays } from "../../contracts/claim-plan-days";
import { findPlans } from "../../contracts/find-plans";
import { deleteStoredFile } from "../../files/delete-stored-file";
import { deleteUploadedBlob } from "../../library/sources/upload-blob";
import { readSchoolFacts } from "../access/school-facts";
import { workInSchool } from "../access/work-in-school";
import {
  beginSchoolWork,
  delaySchoolWork,
  finishSchoolWork,
  oweSchoolWork,
} from "../due/school-due";
import { findPlace } from "../places/find-place";
import { toSchoolPlan } from "../plans/school-plan";
import { liveRole } from "../roles/role-rules";
import { getSchoolsApp } from "../schools-app";
import { deleteSchool } from "../schools/delete-school";
import { actAsOwner, deleteAsOwner } from "./as-owner";
import { logDeletion } from "./deletion-log";
import { forgetOldHistory } from "./forget-history";
import { forgetMessages } from "./forget-messages";
import { forgetWork } from "./forget-work";
import { type Held, lockRecords, readHeld } from "./hold-records";
import { deleteSchoolFiles, getSchoolFolder, listSchoolFiles } from "./school-files";

/** The last word before a school is deleted, which waits this long for an answer. */
const NOTICE_DAYS = 14;

/** Roles that run a school, whoever has them now. */
const RUNS_IT = {
  reach: { in: ["network", "school"] },
  role: { in: ["office", "principal", "townOffice"] },
} satisfies Filter<"schoolRoles">;

async function findWhoRunsIt(schoolId: string): Promise<string[]> {
  const personIds = await workInSchool(schoolId, async ({ db: client }) => {
    const roles = await client.query.schoolRoles.findMany({
      columns: { personId: true },
      where: { ...liveRole(new Date()), ...RUNS_IT },
    });

    return roles.map(({ personId }) => personId);
  });

  const logins = await db.query.schoolLogins.findMany({
    columns: {},
    where: { personId: { in: personIds ?? [] }, schoolId },
    with: { user: { columns: { email: true } } },
  });

  return logins.map(({ user }) => user.email);
}

/**
 * Whoever accepted to answer for the records, whoever signed and whoever runs it: they're told before, and
 * sent the certificate after.
 */
async function findWhoAnswers(schoolId: string): Promise<string[]> {
  const agreement = await db.query.schoolAgreements.findFirst({
    orderBy: { acceptedAt: "desc" },
    where: { refusedAt: { isNull: true }, schoolId },
  });

  const [login, contract, running] = await Promise.all([
    agreement &&
      db.query.schoolLogins.findFirst({
        columns: {},
        where: { personId: agreement.acceptedById, schoolId },
        with: { user: { columns: { email: true } } },
      }),
    db.query.organizationContracts.findFirst({
      orderBy: { createdAt: "desc" },
      where: { contactEmail: { isNotNull: true }, organizationId: schoolId },
    }),
    findWhoRunsIt(schoolId),
  ]);

  const emails = [login?.user.email, contract?.contactEmail, ...running].filter(
    (email) => typeof email === "string",
  );

  return [...new Set(emails)];
}

/** The signed papers and the invoices, which aren't in the school's folder, and its crest, which is public. */
async function deleteOtherFiles(schoolId: string): Promise<number> {
  const contracts = await db.query.organizationContracts.findMany({
    columns: { fileUrl: true },
    where: { organizationId: schoolId },
    with: { payments: { columns: { fileUrl: true } } },
  });

  const { crestUrl } = foundRow(await db.query.schools.findFirst({ where: { id: schoolId } }));

  const papers = contracts
    .flatMap(({ fileUrl, payments }) => [fileUrl, ...payments.map((payment) => payment.fileUrl)])
    .filter((path) => path !== null);

  await Promise.all([
    ...papers.map((path) => deleteUploadedBlob(path)),
    crestUrl && deleteStoredFile({ url: crestUrl }),
  ]);

  return papers.length + (crestUrl ? 1 : 0);
}

async function deleteFiles(schoolId: string): Promise<number> {
  let count = 0;

  for await (const paths of listSchoolFiles(getSchoolFolder(schoolId))) {
    count += await deleteSchoolFiles({ paths, schoolId });
  }

  return count + (await deleteOtherFiles(schoolId));
}

/** Looks in every table there is and in the store, and throws while anything of the school is left. */
async function proveGone(schoolId: string): Promise<void> {
  const left = await deleteAsOwner(async (client) => {
    const found: string[] = [];

    for (const table of closedSchoolModels.map((model) => model.table)) {
      // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
      const { rows } = await client.execute<object>(
        sql`SELECT 1 FROM ${sql.identifier(table)} WHERE school_id = ${schoolId}::uuid LIMIT 1`,
      );

      if (rows.length > 0) {
        found.push(table);
      }
    }

    return found;
  });

  for await (const paths of listSchoolFiles(getSchoolFolder(schoolId))) {
    left.push(...paths.map(() => "files"));
  }

  if (left.length > 0) {
    throw new Error(`The school ${schoolId} still has ${[...new Set(left)].join(", ")}.`);
  }
}

/** Everything of a school, whatever its plan says. Run again after it died halfway, it ends in the same place. */
export async function deleteAllOfSchool(schoolId: string): Promise<void> {
  if ((await db.$count(tables.schools, eq(tables.schools.id, schoolId))) > 0) {
    await deleteFiles(schoolId);
    await deleteSchool(schoolId);
  }

  await proveGone(schoolId);
}

/** A held student stays with their family and their records. Everyone else goes, as they would with the school. */
async function deleteEveryoneBut({ ids: heldIds }: Held, schoolId: string): Promise<void> {
  const ofHeld = { childId: { in: heldIds } };

  const kept = await workInSchool(schoolId, async ({ db: client }) => {
    const adults = await client.query.guardians.findMany({ where: ofHeld });
    return [...heldIds, ...adults.map(({ adultId }) => adultId)];
  });

  const heldAndTheirs = kept ?? heldIds;
  const now = new Date();
  const rest = { alsoHeld: heldAndTheirs, now, schoolId };

  await forgetWork({ endedBefore: null, personIds: null, ...rest });
  await forgetMessages({ before: now, ...rest });

  await workInSchool(schoolId, async ({ db: client }) => {
    // A message to a whole class is another family's too, and their copy goes.
    await client
      .delete(tables.messageDeliveries)
      .where(matching.messageDeliveries({ personId: { notIn: heldAndTheirs } }));

    // What's left are talks and meetings about them. Whoever wrote or offered one stays, by name alone.
    const talks = await client.query.schoolMessages.findMany({
      columns: { aboutId: true, senderId: true },
    });

    const meetings = await client.query.meetingSlots.findMany({ where: ofHeld });

    const inTheirTalks = [
      ...talks.flatMap(({ aboutId, senderId }) => [aboutId, senderId]),
      ...meetings.map(({ teacherId }) => teacherId),
    ].filter((id): id is string => id !== null && !heldAndTheirs.includes(id));

    const theirs = { personId: { in: inTheirTalks } };
    await client.delete(tables.contacts).where(matching.contacts(theirs));
    await client.delete(tables.personNotes).where(matching.personNotes(theirs));
    await client.delete(tables.enrollments).where(matching.enrollments(theirs));

    const others = { notIn: [...heldAndTheirs, ...inTheirTalks] };
    await client.delete(tables.recordHolds).where(matching.recordHolds({ personId: others }));
    await client.delete(tables.schoolPeople).where(matching.schoolPeople({ id: others }));
  });

  await forgetOldHistory({ before: now, ...rest });
}

type Closing = { now: Date; schoolId: string };

/**
 * The last look, under the locks a plan and a hold take: whichever comes second sees the first. Who's held then,
 * or null when the school stays.
 */
function beginDeleting({ now, schoolId }: Closing): Promise<Held | null> {
  return db.transaction(async (tx) => {
    const school = foundRow(await tx.query.schools.findFirst({ where: { id: schoolId } }));
    const { parentId, timeZone } = school;
    await lockPlanDays(tx, { headId: parentId ?? schoolId, product: "schools" });

    await lockRecords(tx, schoolId);

    const holders = [{ id: schoolId, lenderId: parentId }];
    const plans = await findPlans({ db: tx, holders, now, product: "schools" });
    const held = await actAsOwner(tx, (client) => readHeld(client, { now, schoolId }));

    const { state } = toSchoolPlan({ now, plan: plans.get(schoolId), timeZone });

    if (state !== "closed" || held.everyone) {
      return null;
    }

    await beginSchoolWork(tx, { kind: "deleteSchool", now, rowId: schoolId });
    return held;
  });
}

/** Everyone but whoever is held, and what a hold may name again after. It's all done again each night. */
async function deleteAroundHeld({ now, schoolId }: Closing): Promise<void> {
  const held = await beginDeleting({ now, schoolId });

  if (held && held.ids.length > 0) {
    await deleteEveryoneBut(held, schoolId);
  }

  await workInSchool(schoolId, ({ db: client }) =>
    delaySchoolWork(client, { dueAt: now, kind: "deleteSchool", rowId: schoolId }),
  );
}

export type ClosedSchool = {
  emails: string[];
  language: string;
  name: string;
  people: number;
  schoolId: string;
};

/** What the place writes in, since these go to an address and not to a page. */
function toLanguage(place: string): string {
  return findPlace({ code: place }).languages[0] ?? DEFAULT_LOCALE;
}

type Tended =
  | { is: "deletable"; school: ClosedSchool }
  /** `unreachable` has nobody to tell, so our team finds someone before anything goes. */
  | { is: "held" | "open" | "told" | "unreachable" | "waiting" };

/**
 * Where a school whose plan ended long ago is: told that it's going, waiting out its last days, or ready to go.
 * One that pays again in time is left as it was.
 */
export async function tendClosedSchool({
  now = new Date(),
  schoolId,
}: {
  now?: Date;
  schoolId: string;
}): Promise<Tended> {
  const work = { kind: "deleteSchool", rowId: schoolId } as const;

  const [school, due] = await Promise.all([
    readSchoolFacts(schoolId),
    db.query.schoolDues.findFirst({ where: { ...work, schoolId } }),
  ]);

  if (school?.plan.state !== "closed") {
    await (due && workInSchool(schoolId, ({ db: client }) => finishSchoolWork(client, work)));
    return { is: "open" };
  }

  // A network goes after its schools, each on its own time.
  if ((await db.$count(tables.schools, eq(tables.schools.parentId, schoolId))) > 0) {
    return { is: "waiting" };
  }

  if (!due) {
    const dueAt = new Date(now.getTime() + NOTICE_DAYS * MS_PER_DAY);
    const emails = await findWhoAnswers(schoolId);

    if (emails.length === 0) {
      reportFailure("A school can't be deleted: nobody is there to tell", { key: schoolId });
      return { is: "unreachable" };
    }

    // Its days only start once they were told.
    await Promise.all(
      emails.map((email) =>
        sendSchoolDeletionNotice({
          email,
          language: toLanguage(school.place),
          on: dueAt,
          school: school.name,
          url: new URL("/settings/data", getSchoolsApp()).toString(),
        }),
      ),
    );

    await workInSchool(schoolId, ({ db: client }) => oweSchoolWork(client, { ...work, dueAt }));
    return { is: "told" };
  }

  if (due.dueAt > now) {
    return { is: "waiting" };
  }

  const held = await workInSchool(schoolId, ({ db: client }) =>
    readHeld(client, { now, schoolId }),
  );

  if (!held || held.everyone) {
    return { is: "held" };
  }

  if (held.ids.length > 0) {
    await deleteAroundHeld({ now, schoolId });
    return { is: "held" };
  }

  const people = await workInSchool(schoolId, ({ db: client }) =>
    client.$count(tables.schoolPeople),
  );

  return {
    is: "deletable",
    school: {
      emails: await findWhoAnswers(schoolId),
      language: toLanguage(school.place),
      name: school.name,
      people: people ?? 0,
      schoolId,
    },
  };
}

/** Looks once more, since a school may pay or be held between two steps. */
export async function deleteClosedSchool(
  schoolId: string,
  { now = new Date() }: { now?: Date } = {},
): Promise<"deleted" | "stays"> {
  // Gone already: the step died after the deletion and before saying so.
  if ((await db.$count(tables.schools, eq(tables.schools.id, schoolId))) > 0) {
    const tended = await tendClosedSchool({ now, schoolId });

    if (tended.is !== "deletable") {
      return "stays";
    }

    const held = await beginDeleting({ now, schoolId });

    if (!held) {
      return "stays";
    }

    if (held.ids.length > 0) {
      await deleteAroundHeld({ now, schoolId });
      return "stays";
    }

    await logDeletion({ personId: null, schoolId });
  }

  await deleteAllOfSchool(schoolId);
  return "deleted";
}

/** The certificate: what was deleted and when, to whoever answered for it. We keep none, since it names them. */
export async function sendCertificate({
  emails,
  language,
  name,
  people,
  schoolId,
}: ClosedSchool): Promise<void> {
  const on = new Date();

  await Promise.all(
    emails.map((email) =>
      sendSchoolDeleted({ email, language, on, people, school: name, schoolId }),
    ),
  );
}
