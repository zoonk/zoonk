"use client";

import { useRoleName } from "@/components/people/role-name";

export function RoleTitle({ name, role }: { name: string | null; role: string }) {
  const nameRole = useRoleName();
  return name ?? nameRole(role);
}
