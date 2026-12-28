import "server-only";
import { type Filter, db, getAddressWhere, matching, sql, tables } from "@zoonk/db";
import { getPublicBrandWhere } from "../../brands/directory/list-brands";
import { getSession } from "../../users/get-session";
import { type OwnPageRefusal } from "../profile/get-own-page";
import { loadPublicPage } from "../public/_utils/public-page";
import { type ReportInput } from "./contract";

/** What a report is about, as its page's address names it. */
export type ReportTarget =
  | { kind: "brand"; slug: string }
  | { kind: "person"; username: string }
  | { kind: "project"; projectId: string; username: string };

const REPORT_LOCK_NAMESPACE = 51_886;

/** Past this many from people who aren't signed in, one more tells staff nothing new. */
const MAX_OPEN_ANONYMOUS = 20;

type Target = { organizationId: string } | { personId: string } | { projectId: string };

function toColumns(target: Target) {
  return {
    organizationId: "organizationId" in target ? target.organizationId : null,
    personId: "personId" in target ? target.personId : null,
    projectId: "projectId" in target ? target.projectId : null,
  };
}

/** Only what anyone can open can be reported, so a report never says a private page exists. */
async function findTarget(target: ReportTarget): Promise<Target | null> {
  if (target.kind === "brand") {
    const brand = await db.query.organizations.findFirst({
      columns: { id: true },
      where: { AND: [getPublicBrandWhere(), getAddressWhere(target.slug)] },
    });

    return brand ? { organizationId: brand.id } : null;
  }

  const page = await loadPublicPage(target.username);

  if (!page) {
    return null;
  }

  if (target.kind === "person") {
    return { personId: page.userId };
  }

  return page.projects.some(({ id }) => id === target.projectId)
    ? { projectId: target.projectId }
    : null;
}

/** One open report from each person about each thing, holding what they said last. */
async function saveReport({
  input,
  reporterId,
  target,
}: {
  input: ReportInput;
  reporterId: string | null;
  target: Target;
}): Promise<void> {
  const row = { reason: input.reason, words: input.words || null };

  await db.transaction(async (tx) => {
    await tx.execute(
      sql`SELECT pg_advisory_xact_lock(${REPORT_LOCK_NAMESPACE}::int, hashtext(${JSON.stringify(target)}))::text`,
    );

    const open = { ...target, resolvedAt: { isNull: true } } satisfies Filter<"reports">;

    if (reporterId) {
      const { rowCount } = await tx
        .update(tables.reports)
        .set(row)
        .where(matching.reports({ ...open, reporterId }));

      if (rowCount) {
        return;
      }
    } else {
      const count = await tx.$count(
        tables.reports,
        matching.reports({ ...open, reporterId: { isNull: true } }),
      );

      if (count >= MAX_OPEN_ANONYMOUS) {
        return;
      }
    }

    await tx.insert(tables.reports).values({ ...row, ...toColumns(target), reporterId });
  });
}

/** Anyone may report a page, signed in or not. Nobody is told who did. */
export async function reportPage({
  input,
  target,
}: {
  input: ReportInput;
  target: ReportTarget;
}): Promise<{ status: "notFound" | "reported" }> {
  const [session, found] = await Promise.all([getSession(), findTarget(target)]);
  const reporterId = session?.user.id ?? null;

  if (!found || ("personId" in found && found.personId === reporterId)) {
    return { status: "notFound" };
  }

  await saveReport({ input, reporterId, target: found });
  return { status: "reported" };
}

/** The owner of a page staff took down asks them to look at it again. */
export async function askForPageReview(
  words: string,
): Promise<OwnPageRefusal | { status: "notFound" } | { status: "reported" }> {
  const session = await getSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  if (session.user.isAnonymous) {
    return { status: "accountNeeded" };
  }

  const userId = session.user.id;

  const profile = await db.query.profiles.findFirst({
    columns: { userId: true },
    where: { removedAt: { isNotNull: true }, userId },
  });

  if (!profile) {
    return { status: "notFound" };
  }

  await saveReport({
    input: { reason: "other", words },
    reporterId: userId,
    target: { personId: userId },
  });

  return { status: "reported" };
}
