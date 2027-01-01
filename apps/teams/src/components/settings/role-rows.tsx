"use client";

import { useWhoTitle, useWhoWords } from "@/components/library/who-words";
import { toFacePerson } from "@/components/look/to-face-person";
import { getCompanyPath } from "@/lib/company-paths";
import { OWN_COURSES_PATH } from "@/lib/library-paths";
import { type getRoles } from "@/lib/reads";
import { useRoleWords } from "@/lib/role-words";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { FaceStack } from "@zoonk/learn/_components/person-face";
import { useExtracted } from "next-intl";
import { ROLES_PATH } from "./settings-places";

const FACE = 32;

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
            <ListRowContent>
              <ListRowTitle>{words[role].name}</ListRowTitle>
              <ListRowDescription>{words[role].can}</ListRowDescription>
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
        <ListRowLink href={getCompanyPath(company, OWN_COURSES_PATH)}>
          <ListRowContent>
            <ListRowTitle>{whoTitle}</ListRowTitle>
          </ListRowContent>
          <ListRowTrailing>{whoWords[whoLearnsAlone]}</ListRowTrailing>
        </ListRowLink>
        {emailDomain && (
          <ListRow>
            <ListRowContent>
              <ListRowTitle>
                {t({
                  description:
                    "Setting: whoever has an email of the company's own domain can ask to join, and somebody says yes. {domain} is it, such as finchhome.com.",
                  message: "Anybody at {domain} can ask to join",
                  values: { domain: emailDomain },
                })}
              </ListRowTitle>
            </ListRowContent>
          </ListRow>
        )}
      </ListGroup>
    </>
  );
}
