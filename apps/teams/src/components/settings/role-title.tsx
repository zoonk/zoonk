"use client";

import { useRoleWords } from "@/lib/role-words";
import { type RoleRow } from "@zoonk/core/teams/settings/roles";

export function RoleTitle({ role }: { role: RoleRow }) {
  return useRoleWords()[role].name;
}
