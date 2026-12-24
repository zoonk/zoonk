"use server";

import { changeTeams } from "@zoonk/core/teams/access/run-teams-capability";
import { closeCompany, openAgain } from "@zoonk/core/teams/data/close-company";
import { deleteCompany } from "@zoonk/core/teams/data/delete-company";
import { type Unchecked } from "@zoonk/utils/unchecked";

const NOT_FOUND = { status: "notFound" } as const;

export async function closeCompanyAction(company: Unchecked<string>) {
  return typeof company === "string" ? closeCompany(company) : NOT_FOUND;
}

export async function openAgainAction(company: Unchecked<string>) {
  return typeof company === "string" ? changeTeams(openAgain, { company, input: {} }) : NOT_FOUND;
}

export async function deleteCompanyAction(company: Unchecked<string>, name: Unchecked<string>) {
  return typeof company === "string" && typeof name === "string"
    ? deleteCompany({ company, name })
    : NOT_FOUND;
}
