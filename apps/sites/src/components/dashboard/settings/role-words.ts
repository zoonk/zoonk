"use client";

import { type BrandRole } from "@zoonk/core/brands/team/roles";
import { useExtracted } from "next-intl";

export const ROLES: BrandRole[] = ["member", "admin", "owner"];

export function useRoleWords(): Record<BrandRole, { can: string; name: string }> {
  const t = useExtracted();

  return {
    admin: {
      can: t("Also approves changes and exports people"),
      name: t({ description: "A role on a company's team.", message: "Admin" }),
    },
    member: {
      can: t("Sees people, and edits the page, products, courses and jobs"),
      name: t({ description: "A role on a company's team.", message: "Member" }),
    },
    owner: {
      can: t("Also handles billing, the address and the team"),
      name: t({ description: "A role on a company's team.", message: "Owner" }),
    },
  };
}
