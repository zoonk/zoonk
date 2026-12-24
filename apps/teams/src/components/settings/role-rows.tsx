"use client";

import { getCompanyPath } from "@/lib/company-paths";
import { useRoleWords } from "@/lib/role-words";
import { type RoleRow } from "@zoonk/core/teams/settings/roles";
import {
  ListGroup,
  ListRowContent,
  ListRowDescription,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PersonAvatar } from "@zoonk/ui/components/person-avatar";
import { useFormatter } from "next-intl";

/** Each role, who has it, and what it opens. Everybody learns, so that one leads to everybody. */
export function RoleRows({
  company,
  roles,
}: {
  company: string;
  roles: readonly { names: string[]; people: number; role: RoleRow }[];
}) {
  const words = useRoleWords();
  const format = useFormatter();

  return (
    <ListGroup>
      {roles.map(({ names, people, role }) => (
        <ListRowLink
          href={getCompanyPath(company, role === "learns" ? "/people" : `/settings/roles/${role}`)}
          key={role}
        >
          <ListRowContent>
            <ListRowTitle>{words[role].name}</ListRowTitle>
            <ListRowDescription>{words[role].can}</ListRowDescription>
          </ListRowContent>
          <span className="hidden shrink-0 -space-x-1.5 self-center sm:flex">
            {names.map((name) => (
              <PersonAvatar
                className="ring-background ring-2"
                key={name}
                person={{ name }}
                size="default"
              />
            ))}
          </span>
          <ListRowTrailing className="min-w-8 justify-end">{format.number(people)}</ListRowTrailing>
        </ListRowLink>
      ))}
    </ListGroup>
  );
}
