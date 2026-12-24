"use client";

import { useChange } from "@/components/use-change";
import { stopLinkAction } from "@/lib/actions/company-actions";
import { getCompanyPath } from "@/lib/company-paths";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useFormatMomentDate } from "@zoonk/learn/_utils/iso-date";
import { LearnLink } from "@zoonk/learn/learn-link";
import { Button, buttonVariants } from "@zoonk/ui/components/button";
import { LinkIcon, PlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";

type JoinLink = {
  endsAt: Date;
  group: string | null;
  id: string;
  joined: number;
  madeBy: string | null;
  maxPeople: number | null;
};

function StopLink({ company, id }: { company: string; id: string }) {
  const t = useExtracted();
  const { change, pending } = useChange();

  return (
    <Button
      busy={pending}
      className="self-center"
      onClick={() => change(() => stopLinkAction(company, id))}
      variant="outline"
    >
      {t({ description: "Ends a link before its day.", message: "Stop it" })}
    </Button>
  );
}

/** Links people can still join with, each with how far it got. */
export function JoinLinks({ company, links }: { company: string; links: JoinLink[] }) {
  const t = useExtracted();
  const formatDate = useFormatMomentDate();

  return (
    <PageSection>
      <PageSectionTitle>{t("Links to join")}</PageSectionTitle>
      {links.length > 0 && (
        <ListGroup>
          {links.map(({ endsAt, group, id, joined, madeBy, maxPeople }) => (
            <ListRow key={id}>
              <ListRowIcon>
                <LinkIcon aria-hidden="true" />
              </ListRowIcon>
              <ListRowContent>
                <ListRowTitle>
                  {t("{joined} of {people} joined", {
                    joined: String(joined),
                    people: String(maxPeople ?? joined),
                  })}
                </ListRowTitle>
                <ListRowDescription>
                  {[group, madeBy, t("until {day}", { day: formatDate(endsAt) })]
                    .filter(Boolean)
                    .join(", ")}
                </ListRowDescription>
              </ListRowContent>
              <StopLink company={company} id={id} />
            </ListRow>
          ))}
        </ListGroup>
      )}
      <LearnLink
        className={buttonVariants({ className: "self-start", variant: "outline" })}
        href={getCompanyPath(company, "/people/link")}
      >
        <PlusIcon aria-hidden="true" />
        {t("New link")}
      </LearnLink>
    </PageSection>
  );
}
