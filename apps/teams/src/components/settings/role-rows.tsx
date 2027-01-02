"use client";

import { useWhoTitle, useWhoWords } from "@/components/library/who-words";
import { toFacePerson } from "@/components/look/to-face-person";
import { getCompanyPath } from "@/lib/company-paths";
import { OWN_COURSES_PATH } from "@/lib/library-paths";
import { type getRoles } from "@/lib/reads";
import { useRoleWords } from "@/lib/role-words";
import {
  ListGroup,
  ListRowContent,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { FaceStack } from "@zoonk/learn/_components/person-face";
import {
  AtSignIcon,
  ClipboardListIcon,
  GlobeIcon,
  KeyRoundIcon,
  PencilIcon,
  UsersIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";
import { ROLES_PATH } from "./settings-places";
import { ValueRow } from "./value-row";

const FACE = 32;

const ICONS = {
  leads: UsersIcon,
  owns: KeyRoundIcon,
  runs: ClipboardListIcon,
  writes: PencilIcon,
} as const;

function RoleIcon({ role }: { role: keyof typeof ICONS }) {
  const Icon = ICONS[role];

  return (
    <ListRowIcon>
      <Icon aria-hidden="true" />
    </ListRowIcon>
  );
}

export function RoleRows({
  company,
  emailDomain,
  roles,
  whoLearnsAlone,
}: Awaited<ReturnType<typeof getRoles>> & {
  company: string;
  whoLearnsAlone: "everyone" | "nobody" | "someGroups";
}) {
  const t = useExtracted();
  const words = useRoleWords();
  const whoTitle = useWhoTitle();
  const whoWords = useWhoWords();

  return (
    <>
      <ListGroup>
        {roles.map(({ count, people, role }) => (
          <ListRowLink
            className="min-h-16"
            href={getCompanyPath(company, `${ROLES_PATH}/${role}`)}
            key={role}
          >
            <RoleIcon role={role} />
            <ListRowContent>
              <ListRowTitle>{words[role].name}</ListRowTitle>
            </ListRowContent>
            <FaceStack
              className="shrink-0 self-center"
              count={count}
              most={3}
              people={people.map((person) => toFacePerson(person))}
              size={FACE}
            />
          </ListRowLink>
        ))}
      </ListGroup>
      <ListGroup>
        <ValueRow
          icon={GlobeIcon}
          name={whoTitle}
          open={{ href: getCompanyPath(company, OWN_COURSES_PATH) }}
        >
          {whoWords[whoLearnsAlone]}
        </ValueRow>
        {emailDomain && (
          <ValueRow
            icon={AtSignIcon}
            name={t({
              description:
                "Setting: whoever has an email of the company's own domain can ask to join, and somebody says yes. Beside it is the domain, such as finchhome.com.",
              message: "Can ask to join",
            })}
          >
            {emailDomain}
          </ValueRow>
        )}
      </ListGroup>
    </>
  );
}
