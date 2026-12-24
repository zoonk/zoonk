import "server-only";
import { cacheAdminData } from "@/data/_utils/admin-data-cache";
import { getTeamsCustomer, getTeamsRequest } from "@zoonk/core/teams/staff/get-teams-customer";
import { type TeamsView, listTeamsCustomers } from "@zoonk/core/teams/staff/list-teams-customers";
import { notFound } from "next/navigation";

const cachedList = cacheAdminData(
  (view: TeamsView, limit: number, offset: number, search?: string) =>
    listTeamsCustomers({ limit, offset, search, view }),
);

export async function listTeams(params: {
  limit: number;
  offset: number;
  search?: string;
  view: TeamsView;
}) {
  const list = await cachedList(params.view, params.limit, params.offset, params.search);
  return list.status === "ready" ? list : notFound();
}

/** A company, or null for the id of a request from somebody we have no company for. */
export const getTeam = cacheAdminData(async (id: string) => {
  const customer = await getTeamsCustomer(id);
  return customer.status === "ready" ? customer : null;
});

export const getTeamRequest = cacheAdminData(getTeamsRequest);
