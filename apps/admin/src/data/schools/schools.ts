import "server-only";
import { cacheAdminData } from "@/data/_utils/admin-data-cache";
import { getContentUse } from "@zoonk/core/schools/staff/content-use";
import {
  getContractRequest,
  getCustomerUse,
  getSchoolCustomer,
} from "@zoonk/core/schools/staff/get-customer";
import { type CustomerView, listSchoolCustomers } from "@zoonk/core/schools/staff/list-customers";
import { notFound } from "next/navigation";

const cachedList = cacheAdminData(
  (view: CustomerView, limit: number, offset: number, search?: string) =>
    listSchoolCustomers({ limit, offset, search, view }),
);

export async function listSchools(params: {
  limit: number;
  offset: number;
  search?: string;
  view: CustomerView;
}) {
  const list = await cachedList(params.view, params.limit, params.offset, params.search);
  return list.status === "ready" ? list : notFound();
}

/** A school or network, or null for the id of a request from somebody we have no school for. */
export const getSchool = cacheAdminData(async (id: string) => {
  const customer = await getSchoolCustomer(id);
  return customer.status === "ready" ? customer : null;
});

export const getRequest = cacheAdminData(getContractRequest);

/** What was written on its contract, and the most that may be. */
export const getContent = cacheAdminData(getContentUse);

const SHOWN_MONTHS = 12;

export const getSchoolUse = cacheAdminData(async (id: string) => {
  const use = await getCustomerUse({ id, months: SHOWN_MONTHS });
  return use.status === "ready" ? use : null;
});
