import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { getRequestForStaff } from "@zoonk/core/contracts/get-request";
import { getContentUse } from "@zoonk/core/schools/staff/content-use";
import { getCustomerUse, getSchoolCustomer } from "@zoonk/core/schools/staff/get-customer";
import { type CustomerView, listSchoolCustomers } from "@zoonk/core/schools/staff/list-customers";

async function cachedListSchools(
  view: CustomerView,
  limit: number,
  offset: number,
  search?: string,
) {
  "use cache: private";
  await requireAdminRouteAccess();

  const list = await listSchoolCustomers({ limit, offset, search, view });
  return list.status === "ready" ? list : { customers: [], toDo: 0, total: 0 };
}

export function listSchools(params: {
  limit: number;
  offset: number;
  search?: string;
  view: CustomerView;
}) {
  return cachedListSchools(params.view, params.limit, params.offset, params.search);
}

/** A school or network, or null for the id of a request from somebody we have no school for. */
export async function getSchool(id: string) {
  "use cache: private";
  await requireAdminRouteAccess();

  const customer = await getSchoolCustomer(id);
  return customer.status === "ready" ? customer : null;
}

export async function getRequest(id: string) {
  "use cache: private";
  await requireAdminRouteAccess();

  return getRequestForStaff(id, "schools");
}

/** What was written on its contract, and the most that may be. */
export async function getContent(id: string) {
  "use cache: private";
  await requireAdminRouteAccess();

  return getContentUse(id);
}

const SHOWN_MONTHS = 12;

export async function getSchoolUse(id: string) {
  "use cache: private";
  await requireAdminRouteAccess();

  const use = await getCustomerUse({ id, months: SHOWN_MONTHS });
  return use.status === "ready" ? use : null;
}
