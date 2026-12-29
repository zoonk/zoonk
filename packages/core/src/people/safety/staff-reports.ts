import "server-only";
import { type PasskeyAssertion } from "@zoonk/auth/passkeys/passkey-approval-contract";
import {
  type Filter,
  type Report,
  type TransactionClient,
  asc,
  count,
  db,
  eq,
  foundRow,
  matching,
  min,
  sql,
  tables,
} from "@zoonk/db";
import { type ReportOutcome, type ReportReason } from "@zoonk/db/enums";
import { lockLearner } from "@zoonk/db/learner-writes";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getUserSessionCacheTag } from "../../cache/tags";
import { type StaffSessionRefusal, getStaffSessionUser } from "../../staff/_utils/staff-session";
import { approveStaffWrite } from "../../staff/staff-write-approval";
import { type StaffWriteHold } from "../../staff/staff-write-hold";
import { isUploadedPicture } from "../_utils/uploaded-picture";
import { readPageWords } from "../publish/_utils/page-words";
import { expirePage, owePageNotice, owePageRemoval } from "../publish/page-notice";
import { dropWaiting } from "./waiting-changes";

const OPEN = { resolvedAt: { isNull: true } } satisfies Filter<"reports">;

const LIST_LIMIT = 300;

export type ReportSettled = StaffSessionRefusal | StaffWriteHold | { status: "done" | "notFound" };

/** Internal bridge for Admin's inbox, which checks staff itself. */
export function countOpenReports() {
  return db
    .select({ count: count(), oldest: min(tables.reports.createdAt) })
    .from(tables.reports)
    .where(matching.reports(OPEN))
    .then(foundRow);
}

const PERSON = {
  columns: { banned: true, id: true, image: true, name: true, username: true },
  with: {
    profile: { columns: { line: true, publishedAt: true, removedAt: true, removedReason: true } },
  },
} as const;

type ReportSaid = {
  /** The page's own owner, asking staff to look again. */
  byOwner: boolean;
  createdAt: Date;
  id: string;
  /** The project it's about, when it isn't the whole page. */
  project: { id: string; imageUrl: string | null; title: string } | null;
  reason: ReportReason;
  /** Null when they weren't signed in, or their account closed. */
  reporter: { id: string; name: string } | null;
  words: string | null;
};

function toSaid({
  ownerId,
  project,
  row,
}: {
  ownerId: string | null;
  project: ReportSaid["project"];
  row: Pick<Report, "createdAt" | "id" | "reason" | "words"> & { reporter: ReportSaid["reporter"] };
}): ReportSaid {
  const { createdAt, id, reason, reporter, words } = row;

  return {
    byOwner: reporter !== null && reporter.id === ownerId,
    createdAt,
    id,
    project,
    reason,
    reporter,
    words,
  };
}

/** Every page's oldest report comes before any page's second, so many about one never hide another. */
async function listOldestOfEachPage(): Promise<string[]> {
  const { createdAt, id, organizationId, personId, projectId } = tables.reports;
  const page = sql`COALESCE(${personId}, ${tables.projects.userId}, ${organizationId})`;

  const rows = await db
    .select({ id })
    .from(tables.reports)
    .leftJoin(tables.projects, eq(tables.projects.id, projectId))
    .where(matching.reports(OPEN))
    .orderBy(
      sql`row_number() OVER (PARTITION BY ${page} ORDER BY ${createdAt}, ${id})`,
      asc(createdAt),
      asc(id),
    )
    .limit(LIST_LIMIT);

  return rows.map((row) => row.id);
}

async function readOpenReports() {
  const ids = await listOldestOfEachPage();

  return db.query.reports.findMany({
    orderBy: (row) => [asc(row.createdAt), asc(row.id)],
    where: { id: { in: ids } },
    with: {
      organization: { columns: { id: true, logo: true, name: true, slug: true } },
      person: PERSON,
      project: { columns: { id: true, imageUrl: true, title: true }, with: { user: PERSON } },
      reporter: { columns: { id: true, name: true } },
    },
  });
}

type OpenReport = Awaited<ReturnType<typeof readOpenReports>>[number];

function groupReports(rows: readonly OpenReport[]) {
  const people = Map.groupBy(
    rows.filter(({ person, project }) => person ?? project),
    ({ person, project }) => person?.id ?? project?.user.id,
  );

  const brands = Map.groupBy(
    rows.filter(({ organization }) => organization),
    ({ organization }) => organization?.id,
  );

  return {
    brands: [...brands.values()].flatMap((reports) => {
      const brand = reports[0]?.organization;

      return brand
        ? [{ brand, reports: reports.map((row) => toSaid({ ownerId: null, project: null, row })) }]
        : [];
    }),
    people: [...people.values()].flatMap((reports) => {
      const person = reports[0]?.person ?? reports[0]?.project?.user;

      return person
        ? [
            {
              person,
              reports: reports.map((row) =>
                toSaid({
                  ownerId: person.id,
                  project: row.project && {
                    id: row.project.id,
                    imageUrl: row.project.imageUrl,
                    title: row.project.title,
                  },
                  row,
                }),
              ),
            },
          ]
        : [];
    }),
  };
}

type ReportedPerson = ReturnType<typeof groupReports>["people"][number];

/** A page that's down opens for nobody else, so staff read what it would say from here. */
async function withWords({ person, reports }: ReportedPerson) {
  const words = person.profile?.removedAt ? await readPageWords({ userId: person.id }) : null;
  return { person, reports, words: words?.map(({ text }) => text) ?? null };
}

/** What people reported and nobody answered, a page at a time, the longest waiting first. */
export async function listOpenReports() {
  const staff = await getStaffSessionUser();

  if (staff.status !== "ready") {
    return staff;
  }

  const { brands, people } = groupReports(await readOpenReports());

  return {
    brands,
    people: await Promise.all(people.map((group) => withWords(group))),
    status: "ready" as const,
  };
}

/** Every open report about their page or anything on it. */
async function resolveReports(
  tx: TransactionClient,
  {
    outcome,
    staffId,
    where,
  }: { outcome: ReportOutcome; staffId: string; where: Filter<"reports"> },
): Promise<void> {
  await tx
    .update(tables.reports)
    .set({ outcome, resolvedAt: new Date(), resolvedById: staffId })
    .where(matching.reports({ AND: [OPEN, where] }));
}

function aboutPerson(personId: string) {
  return { OR: [{ personId }, { project: { userId: personId } }] } satisfies Filter<"reports">;
}

/** The page's own rows say whose files these were, so the addresses go with the files. */
async function dropPictureAddresses(tx: TransactionClient, userId: string): Promise<void> {
  const user = await tx.query.users.findFirst({ columns: { image: true }, where: { id: userId } });

  if (isUploadedPicture(user?.image ?? null)) {
    await tx.update(tables.users).set({ image: null }).where(eq(tables.users.id, userId));
  }

  await tx
    .update(tables.projects)
    .set({ imageUrl: null })
    .where(eq(tables.projects.userId, userId));
}

/**
 * Takes someone's whole page away from everyone but them. The notice it owes deletes its pictures,
 * whose addresses people may have kept. They read why, and can ask staff to look again.
 */
export async function takeDownPersonPage({
  approval,
  personId,
  reason,
}: {
  approval?: PasskeyAssertion;
  personId: string;
  reason: ReportReason;
}): Promise<ReportSettled> {
  const gate = await approveStaffWrite({
    approval,
    write: { kind: "takeDownPersonPage", personId, reason },
  });

  if (gate.status !== "ready") {
    return gate;
  }

  const person = await db.query.profiles.findFirst({
    columns: { userId: true },
    where: { userId: personId },
  });

  if (!person) {
    return { status: "notFound" };
  }

  await db.transaction(async (tx) => {
    await lockLearner(tx, { userId: personId });
    // Under the lock, so it's after every picture already saved.
    const removedAt = new Date();

    await tx
      .update(tables.profiles)
      .set({ removedAt, removedReason: reason })
      .where(eq(tables.profiles.userId, personId));

    await dropPictureAddresses(tx, personId);
    await dropWaiting(tx, personId);

    await resolveReports(tx, {
      outcome: "removed",
      staffId: gate.userId,
      where: aboutPerson(personId),
    });

    await owePageRemoval(tx, { removedAt, userId: personId });
  });

  revalidateCacheTags([getUserSessionCacheTag(personId)]);
  await expirePage({ userId: personId });
  return { status: "done" };
}

/** Gives a page that was taken down back to whoever could read it. Its pictures are gone for good. */
export async function restorePersonPage({
  approval,
  personId,
}: {
  approval?: PasskeyAssertion;
  personId: string;
}): Promise<ReportSettled> {
  const gate = await approveStaffWrite({
    approval,
    write: { kind: "restorePersonPage", personId },
  });

  if (gate.status !== "ready") {
    return gate;
  }

  const restored = await db.transaction(async (tx) => {
    const { rowCount } = await tx
      .update(tables.profiles)
      .set({ removedAt: null, removedReason: null })
      .where(matching.profiles({ removedAt: { isNotNull: true }, userId: personId }));

    if (!rowCount) {
      return false;
    }

    await resolveReports(tx, {
      outcome: "kept",
      staffId: gate.userId,
      where: aboutPerson(personId),
    });

    await owePageNotice(tx, { userId: personId });
    return true;
  });

  if (!restored) {
    return { status: "notFound" };
  }

  await expirePage({ userId: personId });
  return { status: "done" };
}

/**
 * Closes what was reported and leaves the page as it is, up or down. A company's page is taken down
 * where staff run it, so its reports only say how that ended.
 */
export async function keepReportedPage(
  target: { organizationId: string } | { personId: string },
): Promise<ReportSettled> {
  const staff = await getStaffSessionUser();

  if (staff.status !== "ready") {
    return staff;
  }

  const isDown =
    "personId" in target
      ? await db.query.profiles.findFirst({
          columns: { userId: true },
          where: { removedAt: { isNotNull: true }, userId: target.personId },
        })
      : await db.query.brandSites.findFirst({
          columns: { organizationId: true },
          where: { organizationId: target.organizationId, removedAt: { isNotNull: true } },
        });

  await db.transaction((tx) =>
    resolveReports(tx, {
      outcome: isDown ? "removed" : "kept",
      staffId: staff.userId,
      where: "personId" in target ? aboutPerson(target.personId) : target,
    }),
  );

  return { status: "done" };
}
