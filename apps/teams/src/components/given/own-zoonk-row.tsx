"use client";

import { useCompany } from "@/components/app/company-context";
import {
  ListGroup,
  ListRowContent,
  ListRowDescription,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PersonAvatar } from "@zoonk/ui/components/person-avatar";
import { useExtracted } from "next-intl";

/** The way to what's only theirs, on another address. Nobody at the company sees what's there. */
export function OwnZoonkRow() {
  const t = useExtracted();
  const open = useCompany();

  return open ? (
    <ListGroup>
      <ListRowLink href={open.ownZoonkUrl} prefetch={false}>
        <ListRowLeading>
          <PersonAvatar
            size="default"
            person={{ image: open.account.image, name: open.current.personName }}
          />
        </ListRowLeading>
        <ListRowContent className="py-2.5">
          <ListRowTitle>
            {t({
              description:
                "Row that opens somebody's private learning on zoonk.com, apart from their company's.",
              message: "Learn anything you want",
            })}
          </ListRowTitle>
          <ListRowDescription>
            {t({
              description: "Under something at work that no company sees.",
              message: "Only you see it",
            })}
          </ListRowDescription>
        </ListRowContent>
      </ListRowLink>
    </ListGroup>
  ) : null;
}
