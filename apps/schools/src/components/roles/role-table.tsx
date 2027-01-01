"use client";

import { useRoleName } from "@/components/people/role-name";
import { type SchoolArea } from "@zoonk/core/schools/access/areas";
import { type seeRoles } from "@zoonk/core/schools/roles/school-roles";
import {
  ListGroup,
  ListRowContent,
  ListRowDescription,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { LearnLink } from "@zoonk/learn/learn-link";
import { FactSegments } from "@zoonk/ui/components/fact-segments";
import { useExtracted } from "next-intl";
import { type z } from "zod";
import { LevelMark } from "./level-mark";
import { useAreaNames, useReachNames } from "./use-area-names";

type SeenRoles = z.output<typeof seeRoles.output>;
export type SeenRole = SeenRoles["roles"][number];

/** What people ask about first. A role's own page has all of it. */
const SHOWN: readonly SchoolArea[] = [
  "teaching",
  "attendance",
  "marks",
  "notes",
  "health",
  "contacts",
  "money",
  "settings",
];

export function getRolePath(role: string) {
  return `/settings/roles/${encodeURIComponent(role)}` as const;
}

function About({ className, role: { people, reach } }: { className?: string; role: SeenRole }) {
  const t = useExtracted();
  const reaches = useReachNames();

  return (
    <span className={className}>
      <FactSegments
        facts={[
          reaches[reach],
          people.length > 0 &&
            t("{count, plural, one {# person} other {# people}}", { count: people.length }),
        ]}
      />
    </span>
  );
}

/** Where there is room, all roles side by side. An eye sees, a pencil changes. */
function WideTable({ marks, roles }: { marks: string; roles: readonly SeenRole[] }) {
  const t = useExtracted();
  const areas = useAreaNames(marks);
  const nameRole = useRoleName();

  return (
    <table className="hidden w-full table-fixed @min-[40rem]/roles:table">
      <thead>
        <tr>
          <th className="w-36 @min-[50rem]/roles:w-56" scope="col">
            <span className="sr-only">{t("Role")}</span>
          </th>
          {SHOWN.map((area) => (
            <th
              className="text-muted-foreground narrow-words pb-3 text-center align-bottom text-xs font-normal"
              key={area}
              scope="col"
            >
              {areas[area]}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {roles.map((role) => (
          <tr
            className="hover:bg-muted/40 focus-within:bg-muted/40 relative border-t"
            key={role.role}
          >
            <th className="h-16 pe-3 text-start font-normal" scope="row">
              <LearnLink
                className="flex flex-col outline-none after:absolute after:inset-0 focus-visible:underline"
                href={getRolePath(role.role)}
              >
                <span className="text-sm font-medium">{role.name ?? nameRole(role.role)}</span>
                <About className="text-muted-foreground text-xs text-balance" role={role} />
              </LearnLink>
            </th>
            {SHOWN.map((area) => (
              <td key={area}>
                <span className="flex justify-center">
                  <LevelMark level={role.access[area]} />
                </span>
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function RoleTable({ marks, roles }: { marks: string; roles: readonly SeenRole[] }) {
  const nameRole = useRoleName();

  return (
    <div className="@container/roles">
      <WideTable marks={marks} roles={roles} />
      <ListGroup className="@min-[40rem]/roles:hidden">
        {roles.map((role) => (
          <ListRowLink href={getRolePath(role.role)} key={role.role}>
            <ListRowContent className="py-2.5">
              <ListRowTitle>{role.name ?? nameRole(role.role)}</ListRowTitle>
              <ListRowDescription>
                <About role={role} />
              </ListRowDescription>
            </ListRowContent>
          </ListRowLink>
        ))}
      </ListGroup>
    </div>
  );
}
