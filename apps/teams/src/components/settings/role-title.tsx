"use client";

import { useRoleWords } from "@/lib/role-words";
import { type GivenRole } from "@zoonk/core/teams/settings/roles";

export function RoleTitle({ role }: { role: GivenRole }) {
  return useRoleWords()[role].name;
}
