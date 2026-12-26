"use client";

import { getCompanyPath } from "@/lib/company-paths";
import { useRoleWords } from "@/lib/role-words";
import { type RoleRow } from "@zoonk/core/teams/settings/roles";
import {
  ListGroup,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { KeyRoundIcon } from "lucide-react";

/** What somebody may do at the company, with the page that changes it. */
export function PersonRole({ company, role }: { company: string; role: RoleRow }) {
  const { can, name } = useRoleWords()[role];

  return (
    <ListGroup>
      <ListRowLink href={getCompanyPath(company, "/settings/roles")}>
        <ListRowIcon>
          <KeyRoundIcon aria-hidden="true" />
        </ListRowIcon>
        <ListRowContent>
          <ListRowTitle>{name}</ListRowTitle>
          <ListRowDescription>{can}</ListRowDescription>
        </ListRowContent>
      </ListRowLink>
    </ListGroup>
  );
}
