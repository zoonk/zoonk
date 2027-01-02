import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { getRequestForStaff } from "@zoonk/core/contracts/get-request";
import { getTeamsCustomer } from "@zoonk/core/teams/staff/get-teams-customer";
import { type TeamsView, listTeamsCustomers } from "@zoonk/core/teams/staff/list-teams-customers";
import { notFound } from "next/navigation";

async function cachedListTeams(view: TeamsView, limit: number, offset: number, search?: string) {
  "use cache: private";
  await requireAdminRouteAccess();

  const list = await listTeamsCustomers({ limit, offset, search, view });
  return list.status === "ready" ? list : notFound();
}

export function listTeams(params: {
  limit: number;
  offset: number;
  search?: string;
  view: TeamsView;
}) {
  return cachedListTeams(params.view, params.limit, params.offset, params.search);
}

/** A company, or null for the id of a request from somebody we have no company for. */
export async function getTeam(id: string) {
  "use cache: private";
  await requireAdminRouteAccess();

  const customer = await getTeamsCustomer(id);
  return customer.status === "ready" ? customer : null;
}

export async function getTeamRequest(id: string) {
  "use cache: private";
  await requireAdminRouteAccess();
  return getRequestForStaff(id, "teams");
}
