"use client";

import { type SeenTownSchool } from "@zoonk/core/schools/town/see-town-school";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowLeading,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { buttonVariants } from "@zoonk/ui/components/button";
import { PersonAvatar } from "@zoonk/ui/components/person-avatar";
import { CircleAlertIcon, MailIcon, PhoneIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useRoleName } from "../people/role-name";

type Leader = NonNullable<SeenTownSchool["leaders"]>[number];

/** Something only the town's office can move, with the mark every such thing has. */
export function Need({ children }: { children: React.ReactNode }) {
  return (
    <span className="flex items-start gap-1.5 text-xs">
      <CircleAlertIcon aria-hidden="true" className="text-warning mt-px size-3.5 shrink-0" />
      {children}
    </span>
  );
}

function LeaderRow({ leader: { email, isIn, name, phone } }: { leader: Leader }) {
  const t = useExtracted();
  const reach = buttonVariants({ size: "icon", variant: "outline" });

  return (
    <ListRow className="items-center">
      <ListRowLeading>
        <PersonAvatar person={{ name }} size="default" />
      </ListRowLeading>
      <ListRowContent>
        <ListRowTitle>{name}</ListRowTitle>
        {(email ?? phone) && (
          <ListRowDescription className="wrap-anywhere">{email ?? phone}</ListRowDescription>
        )}
        {!isIn && (
          <Need>
            {t({
              description: "Of a school's principal who was invited and never came in.",
              message: "Hasn’t signed in yet",
            })}
          </Need>
        )}
      </ListRowContent>
      {phone && (
        <a aria-label={t("Call {name}", { name })} className={reach} href={`tel:${phone}`}>
          <PhoneIcon aria-hidden="true" />
        </a>
      )}
      {email && (
        <a aria-label={t("Email {name}", { name })} className={reach} href={`mailto:${email}`}>
          <MailIcon aria-hidden="true" />
        </a>
      )}
    </ListRow>
  );
}

/** Who runs a school and how to reach them. */
export function SchoolLeaders({ leaders }: { leaders: readonly Leader[] }) {
  const t = useExtracted();
  const nameRole = useRoleName();

  return (
    <PageSection>
      <PageSectionTitle>{nameRole("principal")}</PageSectionTitle>
      {leaders.length > 0 ? (
        <ListGroup>
          {leaders.map((leader) => (
            <LeaderRow key={leader.id} leader={leader} />
          ))}
        </ListGroup>
      ) : (
        <Need>{t("Nobody yet")}</Need>
      )}
    </PageSection>
  );
}
