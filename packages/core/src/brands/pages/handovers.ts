import "server-only";
import { type PasskeyAssertion } from "@zoonk/auth/passkeys/passkey-approval-contract";
import { type Filter, db, foundRow } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { COURSE_LIST_CACHE_TAG } from "../../cache/tags";
import { lockBrandProducts } from "../../library/products/brand-lock";
import { getStaffSessionUser } from "../../staff/_utils/staff-session";
import { approveStaffWrite } from "../../staff/staff-write-approval";
import { sitePageTags } from "../sites/get-site";
import { siteUrl } from "../sites/site-url";
import { deleteTeamFiles } from "../team/team-content";
import { finishHandover, tellAboutClaim } from "./claim-news";
import { HANDOVER_TIMEOUT, deleteHidden, giveBrandPage, returnToTeam } from "./give-page";

const KEPT_DAYS = 30;

function keptSince(): Date {
  return new Date(Date.now() - KEPT_DAYS * MS_PER_DAY);
}

/** Only a page's last handover can be undone, while someone who owned it still has an account. */
function undoable() {
  return {
    createdAt: { gt: keptSince() },
    organization: { brandSite: { removedAt: { isNull: true } } },
    people: { role: "owner" },
    sweptAt: { isNull: true },
    undoneAt: { isNull: true },
  } satisfies Filter<"brandHandovers">;
}

/** The settled disputes staff can still undo, newest first. */
export async function listUndoableDisputes() {
  const staff = await getStaffSessionUser();

  if (staff.status !== "ready") {
    return staff;
  }

  const recent = await db.query.brandHandovers.findMany({
    orderBy: { createdAt: "desc" },
    where: { createdAt: { gt: keptSince() } },
    with: {
      organization: {
        columns: { domain: true, logo: true, name: true, slug: true },
        with: {
          members: {
            columns: {},
            where: { role: "owner" },
            with: { user: { columns: { email: true } } },
          },
        },
      },
      people: { with: { user: { columns: { email: true } } } },
    },
  });

  const handovers = [
    ...Map.groupBy(recent, ({ organizationId }) => organizationId).values(),
  ].flatMap(([newest]) => newest ?? []);

  const open = await db.query.brandHandovers.findMany({
    columns: { hiddenId: true },
    where: { ...undoable(), hiddenId: { in: handovers.map(({ hiddenId }) => hiddenId) } },
  });

  const ids = new Set(open.map(({ hiddenId }) => hiddenId));

  return {
    disputes: handovers.flatMap(({ createdAt, disputeId, hiddenId, organization, people }) =>
      disputeId && ids.has(hiddenId)
        ? [
            {
              company: organization,
              givenAt: createdAt,
              id: disputeId,
              owners: people.filter(({ role }) => role === "owner").map(({ user }) => user.email),
              runsItNow: organization.members[0]?.user.email ?? null,
            },
          ]
        : [],
    ),
    status: "ready" as const,
  };
}

export type UndoableDispute = Extract<
  Awaited<ReturnType<typeof listUndoableDisputes>>,
  { disputes: unknown }
>["disputes"][number];

/**
 * Gives a page back to the team that lost a dispute, with what it kept there. It's a handover too:
 * whoever had the page meanwhile loses it the same way, and the lessons they published stay on it.
 */
export async function undoHandover({
  approval,
  disputeId,
}: {
  approval?: PasskeyAssertion;
  disputeId: string;
}) {
  const gate = await approveStaffWrite({
    approval,
    write: { disputeId, kind: "undoBrandHandover" },
  });

  if (gate.status !== "ready") {
    return gate;
  }

  const found = await db.query.brandHandovers.findFirst({ where: { disputeId } });

  if (!found) {
    return { status: "notFound" as const };
  }

  const { claimProof, hiddenId, organizationId } = found;

  const undone = await db.transaction(async (tx) => {
    await lockBrandProducts(tx, organizationId);

    const last = await tx.query.brandHandovers.findFirst({
      columns: { hiddenId: true },
      orderBy: { createdAt: "desc" },
      where: { organizationId },
    });

    const kept = await tx.query.brandHandovers.findFirst({
      where: { ...undoable(), hiddenId },
      with: { people: true },
    });

    if (!kept || last?.hiddenId !== hiddenId) {
      return null;
    }

    const meanwhile = await giveBrandPage(tx, {
      organizationId,
      people: kept.people,
      proof: claimProof,
    });

    const tags = await returnToTeam(tx, { hiddenId, organizationId });
    return meanwhile && { former: meanwhile, tags };
  }, HANDOVER_TIMEOUT);

  if (!undone) {
    return { status: "notFound" as const };
  }

  const { former, tags } = undone;

  const company = foundRow(
    await db.query.organizations.findFirst({
      where: { id: organizationId },
      with: { brandSite: true, members: { with: { user: true } } },
    }),
  );

  const news = {
    company: company.name,
    domain: company.domain ?? "",
    language: company.brandSite?.languages[0] ?? "en",
    url: siteUrl({ path: "/", slug: company.slug }),
  };

  revalidateCourseContent([...sitePageTags(organizationId), COURSE_LIST_CACHE_TAG, ...tags]);

  await Promise.all([
    finishHandover({ former, news }),
    tellAboutClaim({
      ...news,
      news: "returned",
      to: company.members.map(({ user }) => user.email),
    }),
  ]);

  return { status: "undone" as const };
}

/** For the daily sweep: what nobody asked back within 30 days is deleted for good. */
export async function sweepHandovers(): Promise<number> {
  const due = await db.query.brandHandovers.findMany({
    where: { createdAt: { lte: keptSince() }, sweptAt: { isNull: true } },
  });

  await Promise.all(
    due.map(async ({ hiddenId, organizationId }) => {
      const { files, tags } = await db.transaction(async (tx) => {
        await lockBrandProducts(tx, organizationId);
        return deleteHidden(tx, hiddenId);
      }, HANDOVER_TIMEOUT);

      revalidateCourseContent(tags);
      await deleteTeamFiles(files);
    }),
  );

  return due.length;
}
