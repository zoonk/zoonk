import "server-only";
import { type PasskeyAssertion } from "@zoonk/auth/passkeys/passkey-approval-contract";
import { type Filter, and, listOf, prisma, related } from "@zoonk/db";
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
const undoable: Filter<"BrandHandover"> = (handover) =>
  and(
    handover.createdAt.gt(keptSince()),
    handover.organization.some((company) => company.brandSite.some({ removedAt: null })),
    handover.people.some({ role: "owner" }),
    handover.sweptAt.isNull(),
    handover.undoneAt.isNull(),
  );

/** The settled disputes staff can still undo, newest first. */
export async function listUndoableDisputes() {
  const staff = await getStaffSessionUser();

  if (staff.status !== "ready") {
    return staff;
  }

  const handovers = await prisma.orm.public.BrandHandover.where((handover) =>
    handover.createdAt.gt(keptSince()),
  )
    .include("organization", (company) =>
      company.select("domain", "logo", "name", "slug").include("members", (members) =>
        members
          .where({ role: "owner" })
          .select("id")
          .include("user", (user) => user.select("email")),
      ),
    )
    .include("people", (people) => people.include("user", (user) => user.select("email")))
    .orderBy((handover) => handover.createdAt.desc())
    .distinct("organizationId")
    .all();

  const open = await prisma.orm.public.BrandHandover.where(undoable)
    .where((row) => row.hiddenId.in(handovers.map(({ hiddenId }) => hiddenId)))
    .select("hiddenId")
    .all();

  const ids = new Set(open.map(({ hiddenId }) => hiddenId));

  return {
    disputes: handovers.flatMap(({ createdAt, disputeId, hiddenId, organization, people }) => {
      if (!disputeId || !ids.has(hiddenId)) {
        return [];
      }

      const { members, ...company } = related(organization);
      const owners = people.filter(({ role }) => role === "owner");

      return [
        {
          company,
          givenAt: createdAt,
          id: disputeId,
          owners: owners.map(({ user }) => related(user).email),
          runsItNow: members[0]?.user?.email ?? null,
        },
      ];
    }),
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

  const found = await prisma.orm.public.BrandHandover.where({ disputeId }).first();

  if (!found) {
    return { status: "notFound" as const };
  }

  const { claimProof, hiddenId, organizationId } = found;

  const undone = await prisma.transaction(async (tx) => {
    await lockBrandProducts(tx, organizationId);

    const last = await tx.orm.public.BrandHandover.where({ organizationId })
      .orderBy((row) => row.createdAt.desc())
      .select("hiddenId")
      .first();

    const kept = await tx.orm.public.BrandHandover.where(undoable)
      .where({ hiddenId })
      .include("people")
      .first();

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

  const company = await prisma.orm.public.Organization.where({ id: organizationId })
    .include("brandSite")
    .include("members", (members) => members.include("user"))
    .firstOrThrow();

  const news = {
    company: company.name,
    domain: company.domain ?? "",
    language: listOf(company.brandSite?.languages ?? null)[0] ?? "en",
    url: siteUrl({ path: "/", slug: company.slug }),
  };

  revalidateCourseContent([...sitePageTags(organizationId), COURSE_LIST_CACHE_TAG, ...tags]);

  await Promise.all([
    finishHandover({ former, news }),
    tellAboutClaim({
      ...news,
      news: "returned",
      to: company.members.map(({ user }) => related(user).email),
    }),
  ]);

  return { status: "undone" as const };
}

/** For the daily sweep: what nobody asked back within 30 days is deleted for good. */
export async function sweepHandovers(): Promise<number> {
  const due = await prisma.orm.public.BrandHandover.where((row) =>
    and(row.createdAt.lte(keptSince()), row.sweptAt.isNull()),
  ).all();

  await Promise.all(
    due.map(async ({ hiddenId, organizationId }) => {
      const { files, tags } = await prisma.transaction(async (tx) => {
        await lockBrandProducts(tx, organizationId);
        return deleteHidden(tx, hiddenId);
      }, HANDOVER_TIMEOUT);

      revalidateCourseContent(tags);
      await deleteTeamFiles(files);
    }),
  );

  return due.length;
}
