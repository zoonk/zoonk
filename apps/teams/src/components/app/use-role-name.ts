"use client";

import { type MyCompany } from "@zoonk/core/teams/company/my-companies";
import { useExtracted } from "next-intl";

/** What somebody is at a company, in the words of the list of roles. */
export function useRoleName(): (person: Pick<MyCompany, "leads" | "role">) => string {
  const t = useExtracted();

  const names = {
    leads: t({ description: "What somebody is at a company: they lead a team.", message: "Leads" }),
    learns: t({
      description: "What somebody is at a company: they only learn there.",
      message: "Learns",
    }),
    owns: t({
      description: "What somebody is at a company, beside “Leads” and “Learns”: they’re its owner.",
      message: "Owns it",
    }),
    runs: t({
      description: "What somebody is at a company: they run its training.",
      message: "Runs training",
    }),
    writes: t({
      description: "What somebody is at a company: they write its courses.",
      message: "Writes",
    }),
  };

  return ({ leads, role }) => names[role === "learns" && leads ? "leads" : role];
}
