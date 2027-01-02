"use client";

import { useChange } from "@/components/use-change";
import { stopLinkAction } from "@/lib/actions/company-actions";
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
import { Button } from "@zoonk/ui/components/button";
import { LinkIcon } from "lucide-react";
import { useExtracted } from "next-intl";

type JoinLink = {
  endsAt: Date;
  group: string | null;
  id: string;
  joined: number;
  madeBy: string | null;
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

/** The ones that still work, each with a way to end it. */
export function JoinLinks({ company, links }: { company: string; links: JoinLink[] }) {
  const t = useExtracted();
  const formatDate = useFormatMomentDate();

  return (
    links.length > 0 && (
      <PageSection>
        <PageSectionTitle>{t("Links to join")}</PageSectionTitle>
        <ListGroup>
          {links.map(({ endsAt, group, id, joined, madeBy }) => (
            <ListRow key={id}>
              <ListRowIcon>
                <LinkIcon aria-hidden="true" />
              </ListRowIcon>
              <ListRowContent>
                <ListRowTitle>
                  {t({
                    description: "How many people came in with a link.",
                    message:
                      "{count, plural, =0 {Nobody joined yet} one {# person joined} other {# people joined}}",
                    values: { count: joined },
                  })}
                </ListRowTitle>
                <ListRowDescription>
                  {[
                    group,
                    madeBy,
                    t({
                      description: "[date] Beside a link that lets people in: its last day.",
                      message: "until {day}",
                      values: { day: formatDate(endsAt) },
                    }),
                  ]
                    .filter(Boolean)
                    .join(", ")}
                </ListRowDescription>
              </ListRowContent>
              <StopLink company={company} id={id} />
            </ListRow>
          ))}
        </ListGroup>
      </PageSection>
    )
  );
}
