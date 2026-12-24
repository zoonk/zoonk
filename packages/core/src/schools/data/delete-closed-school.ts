import "server-only";
import { sendSchoolDeleted, sendSchoolDeletionNotice } from "@zoonk/auth/school-emails";
import { prisma } from "@zoonk/db";
import { closedSchoolModels } from "@zoonk/db/school-models";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { DEFAULT_LOCALE } from "@zoonk/utils/locale";
import { deleteStoredFile } from "../../files/delete-stored-file";
import { deleteUploadedBlob } from "../../library/sources/upload-blob";
import { readSchoolFacts } from "../access/school-facts";
import { workInSchool } from "../access/work-in-school";
import { finishSchoolWork, oweSchoolWork } from "../due/school-due";
import { findPlace } from "../places/find-place";
import { getSchoolsApp } from "../schools-app";
import { deleteSchool } from "../schools/delete-school";
import { deleteAsOwner } from "./as-owner";
import { logDeletion } from "./deletion-log";
import { forgetOldHistory } from "./forget-history";
import { forgetMessages } from "./forget-messages";
import { forgetWork } from "./forget-work";
import { type Held, readHeld } from "./hold-records";
import { deleteSchoolFiles, getSchoolFolder, listSchoolFiles } from "./school-files";

/** The last word before a school is deleted, which waits this long for an answer. */
const NOTICE_DAYS = 14;

/** Whoever answers for the records, and whoever signed: they're told before, and sent the certificate after. */
async function findWhoAnswers(schoolId: string): Promise<string[]> {
  const agreement = await prisma.schoolAgreement.findFirst({
    orderBy: { acceptedAt: "desc" },
    where: { refusedAt: null, schoolId },
  });

  const [account, contract] = await Promise.all([
    agreement && prisma.user.findUnique({ where: { id: agreement.acceptedById } }),
    prisma.organizationContract.findFirst({
      orderBy: { createdAt: "desc" },
      where: { contactEmail: { not: null }, organizationId: schoolId },
    }),
  ]);

  const emails = [account?.email, contract?.contactEmail].filter(
    (email) => typeof email === "string",
  );

  return [...new Set(emails)];
}

/** The signed papers and the invoices, which aren't in the school's folder, and its crest, which is public. */
async function deleteOtherFiles(schoolId: string): Promise<number> {
  const contracts = await prisma.organizationContract.findMany({
    select: { fileUrl: true, payments: { select: { fileUrl: true } } },
    where: { organizationId: schoolId },
  });

  const { crestUrl } = await prisma.school.findUniqueOrThrow({ where: { id: schoolId } });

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
  const left = await deleteAsOwner(async (db) => {
    const found: string[] = [];

    for (const table of closedSchoolModels.map((model) => model.table)) {
      // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
      const rows = await db.$queryRawUnsafe<unknown[]>(
        `SELECT 1 FROM ${table} WHERE school_id = $1::uuid LIMIT 1`,
        schoolId,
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

/** Everything of a school, for good. Run again after it died halfway, it ends in the same place. */
export async function deleteSchoolForGood(
  schoolId: string,
  { isLogged = false }: { isLogged?: boolean } = {},
): Promise<void> {
  if (!(await prisma.school.count({ where: { id: schoolId } }))) {
    return;
  }

  if (!isLogged) {
    await logDeletion({ personId: null, schoolId });
  }

  await deleteFiles(schoolId);
  await deleteSchool(schoolId);
  await proveGone(schoolId);
}

/** A held student stays with their family and their records. Everyone else goes, as they would with the school. */
async function deleteEveryoneBut({ ids: heldIds }: Held, schoolId: string): Promise<void> {
  const kept = await workInSchool(schoolId, async ({ db }) => {
    const adults = await db.guardian.findMany({ where: { childId: { in: heldIds } } });
    return [...heldIds, ...adults.map(({ adultId }) => adultId)];
  });

  const heldAndTheirs = kept ?? heldIds;

  await forgetWork({ endedBefore: null, heldIds: heldAndTheirs, personIds: null, schoolId });
  await forgetMessages({ before: new Date(), heldIds: heldAndTheirs, schoolId });

  await workInSchool(schoolId, async ({ db }) => {
    const others = { notIn: heldAndTheirs };
    await db.recordHold.deleteMany({ where: { personId: others } });
    await db.schoolPerson.deleteMany({ where: { id: others } });
  });

  await forgetOldHistory({ before: new Date(), heldIds: heldAndTheirs, schoolId });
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
  | { is: "held" | "open" | "told" | "waiting" };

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
    prisma.schoolDue.findFirst({ where: { ...work, schoolId } }),
  ]);

  if (school?.plan.state !== "closed") {
    await (due && workInSchool(schoolId, ({ db }) => finishSchoolWork(db, work)));
    return { is: "open" };
  }

  // A network goes after its schools, each on its own time.
  if ((await prisma.school.count({ where: { parentId: schoolId } })) > 0) {
    return { is: "waiting" };
  }

  if (!due) {
    const dueAt = new Date(now.getTime() + NOTICE_DAYS * MS_PER_DAY);
    const emails = await findWhoAnswers(schoolId);
    await workInSchool(schoolId, ({ db }) => oweSchoolWork(db, { ...work, dueAt }));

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

    return { is: "told" };
  }

  if (due.dueAt > now) {
    return { is: "waiting" };
  }

  const held = await workInSchool(schoolId, ({ db }) => readHeld(db, now));

  if (!held || held.everyone) {
    return { is: "held" };
  }

  if (held.ids.length > 0) {
    await deleteEveryoneBut(held, schoolId);
    return { is: "held" };
  }

  const people = await workInSchool(schoolId, ({ db }) => db.schoolPerson.count());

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
