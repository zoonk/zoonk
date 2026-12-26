"use server";

import { closeCompany, openAgain } from "@zoonk/core/teams/data/close-company";
import { deleteCompany } from "@zoonk/core/teams/data/delete-company";
import { deleteRecords } from "@zoonk/core/teams/proof/delete-records";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { NOT_FOUND, changeFor } from "./change-for";

export async function closeCompanyAction(company: Unchecked<string>) {
  return typeof company === "string" ? closeCompany(company) : NOT_FOUND;
}

export async function openAgainAction(company: Unchecked<string>) {
  return changeFor(openAgain, company, {});
}

export async function deleteRecordsAction(company: Unchecked<string>, personId: Unchecked<string>) {
  return changeFor(deleteRecords, company, { personId });
}

export async function deleteCompanyAction(company: Unchecked<string>, name: Unchecked<string>) {
  return typeof company === "string" && typeof name === "string"
    ? deleteCompany({ company, name })
    : NOT_FOUND;
}
