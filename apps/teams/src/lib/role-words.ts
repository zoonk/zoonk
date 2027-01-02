"use client";

import { type RoleRow } from "@zoonk/core/teams/settings/roles";
import { useExtracted } from "next-intl";

export function useRoleWords(): Record<RoleRow, { can: string; name: string }> {
  const t = useExtracted();

  return {
    leads: {
      can: t({
        description: "What somebody who leads a team at a company may do.",
        message: "Gives to their own people",
      }),
      name: t({
        description: "What somebody is at a company: they lead a team.",
        message: "Leads a team",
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
      can: t({
        description:
          "What a company's owner may do that nobody else may: its bill, and closing it.",
        message: "Pays, and can close it",
      }),
      name: t({
        description: "What somebody is at a company, beside “Leads a team”: they’re its owner.",
        message: "Owns it",
      }),
    },
    runs: {
      can: t({
        description: "What somebody who runs a company's training may do.",
        message: "Everything but the bill",
      }),
      name: t({
        description: "What somebody is at a company: they run its training.",
        message: "Runs training",
      }),
    },
    writes: {
      can: t({
        description: "What somebody who writes a company's courses never sees: people's records.",
        message: "Never sees who did what",
      }),
      name: t({
        description: "What somebody is at a company: they write its courses.",
        message: "Makes courses",
      }),
    },
  };
}
