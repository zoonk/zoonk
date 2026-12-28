"use client";

import { AddAdult } from "@/components/people/add-adult";
import { AddContact } from "@/components/people/contact-rows";
import { emailFamiliesAction, inviteFamiliesAction } from "@/lib/access-actions";
import { useChange } from "@/lib/use-change";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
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
import { useSaySent } from "./use-say-sent";

/** Everyone nobody invited yet, in one press: by email, and on paper for whoever the school can't email. */
function InviteAll({
  adults,
  isEmailing,
  isPrinting,
  onEmail,
  onPrint,
}: {
  adults: readonly Adult[];
  isEmailing: boolean;
  isPrinting: boolean;
  onEmail: (adults: readonly Adult[]) => void;
  onPrint: (adults: readonly Adult[]) => void;
}) {
  const t = useExtracted();
  const toEmail = adults.filter(({ hasEmail }) => hasEmail);
  const toPrint = adults.filter(({ hasEmail }) => !hasEmail);

  return (
    <BottomBar>
      <BottomBarActions>
        {toPrint.length > 0 && (
          <Button
            busy={isPrinting}
            icon={<PrinterIcon aria-hidden="true" />}
            onClick={() => onPrint(toPrint)}
            size="lg"
            type="button"
            variant={toEmail.length > 0 ? "outline" : "default"}
          >
            {t("{count, plural, one {Print # code} other {Print # codes}}", {
              count: toPrint.length,
            })}
          </Button>
        )}
        {toEmail.length > 0 && (
          <EnterButton busy={isEmailing} onClick={() => onEmail(toEmail)} size="lg">
            {t({
              description:
                "[button] Sends the parents of a class their invitations. {count} is how many get one.",
              message: "{count, plural, one {Email # invitation} other {Email # invitations}}",
              values: { count: toEmail.length },
            })}
          </EnterButton>
        )}
      </BottomBarActions>
    </BottomBar>
  );
}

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
  const saySent = useSaySent();
  const { change, pending } = useChange();
  const { change: send, pending: isEmailing } = useChange();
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

  const email = (people: readonly Adult[]) =>
    send(
      () => emailFamiliesAction({ classId, personIds: people.map(({ personId }) => personId) }),
      { onDone: saySent },
    );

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
          disabled={pending || isEmailing}
          onEmail={(adult) => email([adult])}
          onPrint={(adult) => print([adult], !adult.goesHome)}
        />
      )}
      {toTakeHome.length > 0 && (
        <InviteAll
          adults={toTakeHome}
          isEmailing={isEmailing}
          isPrinting={pending}
          onEmail={email}
          onPrint={(adults) => print(adults)}
        />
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
