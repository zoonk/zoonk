"use client";

import { useRoleWords } from "@/lib/role-words";
import { type MyCompany } from "@zoonk/core/teams/company/my-companies";

export function useRoleName(): (person: Pick<MyCompany, "leads" | "role">) => string {
  const words = useRoleWords();
  return ({ leads, role }) => words[role === "learns" && leads ? "leads" : role].name;
}
