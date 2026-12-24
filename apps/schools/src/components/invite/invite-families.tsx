"use client";

import { useRelationName } from "@/components/people/role-name";
import { inviteFamiliesAction } from "@/lib/access-actions";
import { useChange } from "@/lib/use-change";
import { type seeFamiliesToInvite } from "@zoonk/core/schools/invitations/invite";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { useFormatMomentDate } from "@zoonk/learn/_utils/iso-date";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { type CardSchool, type CardToPrint, PrintCards } from "@zoonk/print/print-cards";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { PrinterIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type z } from "zod";
import { toInvitationCard } from "./invite-staff";

type Family = z.output<typeof seeFamiliesToInvite.output>[number];

/** A slip for each adult of a class to take home in a child's bag. */
export function InviteFamilies({
  classId,
  className,
  families,
  school,
}: {
  classId: string;
  className: string;
  families: readonly Family[];
  school: CardSchool;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const router = useRouter();
  const nameRelation = useRelationName();
  const { change, pending } = useChange();
  const [printing, setPrinting] = useState<CardToPrint[] | null>(null);
  const formatDay = useFormatMomentDate();

  const print = () =>
    change(
      () =>
        inviteFamiliesAction({
          classId,
          isNew: false,
          personIds: families.map(({ personId }) => personId),
        }),
      {
        onDone: ({ invited }) => {
          setPrinting(
            invited.map(({ children, ...invitation }) =>
              toInvitationCard({ ...invitation, detail: children[0]?.name }),
            ),
          );

          router.refresh();
        },
      },
    );

  return (
    <>
      <ListGroup>
        {families.map(({ children, name, personId, until }) => (
          <ListRow className="items-center" key={personId}>
            <ListRowContent className="py-2.5">
              <ListRowTitle>{name}</ListRowTitle>
              <ListRowDescription>
                {children
                  .map((child) => `${child.name} · ${nameRelation(child.relation)}`)
                  .join(", ")}
              </ListRowDescription>
            </ListRowContent>
            {until && (
              <ListRowTrailing>
                {t("Invited until {day}", { day: formatDay(until) })}
              </ListRowTrailing>
            )}
          </ListRow>
        ))}
      </ListGroup>
      <BottomBar>
        <BottomBarActions>
          <Button
            busy={pending}
            icon={<PrinterIcon aria-hidden="true" />}
            onClick={print}
            size="lg"
            type="button"
          >
            {t("Print their codes")}
          </Button>
        </BottomBarActions>
      </BottomBar>
      {printing && (
        <PrintCards
          language={locale}
          cards={printing}
          onDone={() => setPrinting(null)}
          school={school}
          title={className}
        />
      )}
    </>
  );
}
