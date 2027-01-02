import "server-only";
import { type ContractProduct } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { io } from "next/cache";
import { getStaffSessionUser } from "../staff/_utils/staff-session";
import { readRequest } from "./read-contracts";

/** What somebody asked our team before they were a customer. */
export async function getRequestForStaff(id: string, product: ContractProduct) {
  const staff = await getStaffSessionUser();

  if (staff.status !== "ready") {
    return staff;
  }

  await io();

  const request = isUuid(id) ? await readRequest(id, { now: new Date(), product }) : null;

  if (!request) {
    return { status: "notFound" as const };
  }

  const { organizationId, state } = request;

  return organizationId
    ? { isWaiting: state === "asked", organizationId, status: "opened" as const }
    : { request, status: "ready" as const };
}
