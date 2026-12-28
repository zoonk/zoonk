"use client";

import { AddAdult } from "@/components/people/add-adult";
import { AddContact } from "@/components/people/contact-rows";
import { inviteFamiliesAction } from "@/lib/access-actions";
import { useChange } from "@/lib/use-change";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { type CardSchool, type CardToPrint } from "@zoonk/print/print-cards";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { PlusIcon, PrinterIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import {
  type Adult,
  AdultRow,
  HandOver,
  Invited,
  type Student,
  WhoIsIn,
  WithoutAdult,
  listAdults,
} from "./family-rows";
import { CardsToPrint } from "./invitation-cards";
import { toInvitationCard } from "./invite-staff";

/** Everybody's family in one class: whom the school has nobody for, who still has no code, and who got in. */
export function InviteFamilies({
  classId,
  className,
  school,
  students,
}: {
  classId: string;
  className: string;
  school: CardSchool;
  students: readonly Student[];
}) {
  const t = useExtracted();
  const { change, pending } = useChange();
  const locale = useAppLocale();
  const [printing, setPrinting] = useState<CardToPrint[] | null>(null);

  const [adding, setAdding] = useState<{
    name: string;
    personId: string;
    to: "adult" | "child";
  } | null>(null);

  const alone = students.filter(({ adults }) => adults.length === 0);
  const entered = students.filter(({ adults }) => adults.some(({ isIn }) => isIn));
  const out = listAdults(students).filter(({ isIn }) => !isIn);
  const toTakeHome = out.filter(({ goesHome, isStaff, until }) => goesHome && !isStaff && !until);
  const toHandOver = out.filter(({ goesHome, isStaff, until }) => !goesHome && !isStaff && !until);
  const invited = out.filter(({ until }) => until);

  const print = (people: readonly Adult[], inPerson = false) =>
    change(
      () =>
        inviteFamiliesAction({
          classId,
          inPerson,
          isNew: false,
          personIds: people.map(({ personId }) => personId),
        }),
      {
        onDone: ({ invited: made }) => {
          setPrinting(
            made.map(({ children, ...invitation }) =>
              toInvitationCard({ ...invitation, detail: children[0]?.name, locale }),
            ),
          );
        },
      },
    );

  const addContact = ({ hasContact, name, personId }: Adult) =>
    !hasContact && (
      <Button
        aria-label={t("Add a phone or email for {name}", { name })}
        edge="end"
        icon={<PlusIcon aria-hidden="true" />}
        onClick={() => setAdding({ name, personId, to: "adult" })}
        size="sm"
        variant="ghost"
      >
        {t("Phone or email")}
      </Button>
    );

  return (
    <>
      <WhoIsIn all={students.length} count={entered.length} />
      {toTakeHome.length > 0 && (
        <PageSection>
          <PageSectionTitle>{t("Not invited yet")}</PageSectionTitle>
          <ListGroup>
            {toTakeHome.map((adult) => (
              <AdultRow adult={adult} key={adult.personId}>
                {addContact(adult)}
              </AdultRow>
            ))}
          </ListGroup>
        </PageSection>
      )}
      {toHandOver.length > 0 && (
        <HandOver
          adults={toHandOver}
          contactOf={addContact}
          disabled={pending}
          onPrint={(adult) => print([adult], true)}
        />
      )}
      {alone.length > 0 && (
        <WithoutAdult
          onAdd={({ name, personId }) => setAdding({ name, personId, to: "child" })}
          students={alone}
        />
      )}
      {invited.length > 0 && (
        <Invited
          adults={invited}
          disabled={pending}
          onPrint={(adult) => print([adult], !adult.goesHome)}
        />
      )}
      {toTakeHome.length > 0 && (
        <BottomBar>
          <BottomBarActions>
            <Button
              busy={pending}
              icon={<PrinterIcon aria-hidden="true" />}
              onClick={() => print(toTakeHome)}
              size="lg"
              type="button"
            >
              {t("Print their codes")}
            </Button>
          </BottomBarActions>
        </BottomBar>
      )}
      {adding?.to === "child" && (
        <AddAdult
          hasContact
          name={adding.name}
          onClose={() => setAdding(null)}
          personId={adding.personId}
        />
      )}
      {adding?.to === "adult" && (
        <AddContact onClose={() => setAdding(null)} personId={adding.personId} />
      )}
      <CardsToPrint
        cards={printing}
        onDone={() => setPrinting(null)}
        school={school}
        title={className}
      />
    </>
  );
}
