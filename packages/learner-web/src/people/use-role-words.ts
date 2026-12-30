import { type PublicPerson } from "@zoonk/core/people/public/contract";
import { useExtracted } from "next-intl";
import { useRoleYears } from "./use-role-years";

type Role = PublicPerson["experience"][number]["roles"][number];

/** A job in the words its row draws. */
export function useRoleWords() {
  const t = useExtracted();
  const getYears = useRoleYears();

  return ({ company, role }: { company: string; role: Role }) => ({
    confirmed: role.isConfirmed
      ? t({
          description:
            "What the blue check beside somebody's job means. {company} is where they worked.",
          message: "Confirmed by {company}",
          values: { company },
        })
      : undefined,
    line: role.line,
    title: role.title,
    years: getYears(role),
  });
}
