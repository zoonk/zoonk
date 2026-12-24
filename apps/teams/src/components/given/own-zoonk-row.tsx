"use client";

import { useCompany } from "@/components/app/company-context";
import {
  ListGroup,
  ListRowContent,
  ListRowDescription,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PersonAvatar } from "@zoonk/ui/components/person-avatar";
import { LockIcon } from "lucide-react";
import { useExtracted } from "next-intl";

/** The way to what's only theirs, on another address. Nobody at the company sees what's there. */
export function OwnZoonkRow({ withWords = false }: { withWords?: boolean }) {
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
              message: "Your own Zoonk",
            })}
          </ListRowTitle>
          {withWords && <ListRowDescription>{t("Learn anything you want")}</ListRowDescription>}
        </ListRowContent>
        <ListRowTrailing>
          <LockIcon aria-hidden="true" className="size-3.5" />
          <span className="sr-only">
            {t({
              description: "For screen readers: what's behind this row is private.",
              message: "Only you see it",
            })}
          </span>
        </ListRowTrailing>
      </ListRowLink>
    </ListGroup>
  ) : null;
}
