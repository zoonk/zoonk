"use client";

import { type RoleRow } from "@zoonk/core/teams/settings/roles";
import { useExtracted } from "next-intl";

/** Five words instead of a table of permissions, each with what it opens. */
export function useRoleWords(): Record<RoleRow, { can: string; name: string }> {
  const t = useExtracted();

  return {
    leads: {
      can: t("Their team: who’s done, what’s hard, giving"),
      name: t({
        description: "What somebody is at a company: they lead a team.",
        message: "Leads",
      }),
    },
    learns: {
      can: t("Their own things"),
      name: t({
        description: "What somebody is at a company: they only learn there.",
        message: "Learns",
      }),
    },
    owns: {
      can: t("The bill and closing the company"),
      name: t({
        description:
          "What somebody is at a company, beside “Leads” and “Learns”: they’re its owner.",
        message: "Owns it",
      }),
    },
    runs: {
      can: t("Everything, except the bill"),
      name: t({
        description: "What somebody is at a company: they run its training.",
        message: "Runs it",
      }),
    },
    writes: {
      can: t("Makes courses, sees nobody’s record"),
      name: t({
        description: "What somebody is at a company: they write its courses.",
        message: "Writes",
      }),
    },
  };
}
