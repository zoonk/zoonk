"use client";

import { useRoleName } from "@/components/people/role-name";
import { emailInvitationsAction, inviteStaffAction } from "@/lib/access-actions";
import { useChange } from "@/lib/use-change";
import { type seeStaffToInvite } from "@zoonk/core/schools/invitations/invite";
import { showCode } from "@zoonk/core/schools/keys/key-code";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { useFormatMomentDate } from "@zoonk/learn/_utils/iso-date";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { type CardSchool, type CardToPrint, PrintCards } from "@zoonk/print/print-cards";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { Input } from "@zoonk/ui/components/input";
import { showErrorToast, showSuccessToast } from "@zoonk/ui/components/toast";
import { MailIcon, PrinterIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type z } from "zod";
import { EveryoneIsIn } from "./everyone-is-in";

type Staff = z.output<typeof seeStaffToInvite.output>[number];

export const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/u;

export function toInvitationCard({
  code,
  detail,
  link,
  name,
}: {
  code: string;
  detail?: string;
  link: string;
  name: string;
}): CardToPrint {
  return {
    code: showCode(code),
    detail,
    name,
    // After the `#`, so no server ever writes down what opens it.
    scans: `${location.origin}/join#${link}`,
  };
}

function StaffRow({
  email,
  onEmail,
  person: { classNames, name, personId, roles, until },
}: {
  email: string;
  onEmail: (email: string) => void;
  person: Staff;
}) {
  const t = useExtracted();
  const nameRole = useRoleName();
  const jobs = roles.map((role) => role.name ?? nameRole(role.role));
  const formatDay = useFormatMomentDate();

  return (
    <ListRow className="flex-col items-stretch gap-y-1 pb-3 sm:flex-row sm:items-center sm:pb-0">
      <ListRowContent className="py-2.5">
        <ListRowTitle>{name}</ListRowTitle>
        <ListRowDescription>
          {[...jobs, ...classNames, until && t("Invited until {day}", { day: formatDay(until) })]
            .filter(Boolean)
            .join(" · ")}
        </ListRowDescription>
      </ListRowContent>
      <Input
        aria-label={t("Email of {name}", { name })}
        autoComplete="off"
        className="sm:w-72"
        id={personId}
        inputMode="email"
        onChange={(event) => onEmail(event.target.value)}
        placeholder={t({ description: "An empty box for an email address.", message: "Email" })}
        type="email"
        value={email}
      />
    </ListRow>
  );
}

/**
 * Everyone who works here and can't get in yet: by email, or on paper for the staff room. With nobody to invite
 * it's still this one, so what's being added isn't lost when the first of them joins the list.
 */
export function InviteStaff({
  children,
  hasOthers,
  school,
  schoolId,
  staff,
}: {
  /** Under the list, such as a way to add someone to it. */
  children: React.ReactNode;
  /** Somebody besides the reader works here. */
  hasOthers: boolean;
  school: CardSchool;
  schoolId: string;
  staff: readonly Staff[];
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const router = useRouter();
  const { change, pending } = useChange();
  const [printing, setPrinting] = useState<CardToPrint[] | null>(null);

  /** Only what was typed here, so somebody added to the list meanwhile takes nothing away. */
  const [typed, setTyped] = useState<Partial<Record<string, string>>>({});
  const getEmail = ({ emails, personId }: Staff) => typed[personId] ?? emails[0] ?? "";

  const toEmail = staff.flatMap((person) => {
    const email = getEmail(person).trim();
    return EMAIL.test(email) ? [{ email, personId: person.personId }] : [];
  });

  const send = () =>
    change(() => emailInvitationsAction({ people: toEmail, schoolId }), {
      onDone: ({ sent, unsent }) => {
        if (unsent.length > 0) {
          showErrorToast(t("We couldn’t email {names}. Try again.", { names: unsent.join(", ") }));
        } else {
          showSuccessToast(
            t("{count, plural, one {# invitation sent} other {# invitations sent}}", {
              count: sent,
            }),
          );
        }

        router.refresh();
      },
    });

  const print = () =>
    change(
      () =>
        inviteStaffAction({
          isNew: false,
          personIds: staff.map(({ personId }) => personId),
          schoolId,
        }),
      {
        onDone: ({ invited }) => {
          setPrinting(invited.map((invitation) => toInvitationCard(invitation)));
          router.refresh();
        },
      },
    );

  return (
    <>
      {staff.length === 0 && hasOthers && <EveryoneIsIn />}
      <ListGroup>
        {staff.map((person) => (
          <StaffRow
            email={getEmail(person)}
            key={person.personId}
            onEmail={(email) => setTyped({ ...typed, [person.personId]: email })}
            person={person}
          />
        ))}
      </ListGroup>
      {children}
      {staff.length > 0 && (
        <BottomBar>
          <BottomBarActions
            secondary={
              <Button
                disabled={pending}
                icon={<PrinterIcon aria-hidden="true" />}
                onClick={print}
                size="lg"
                type="button"
                variant="outline"
              >
                {t("Print their codes")}
              </Button>
            }
          >
            <Button
              busy={pending}
              disabled={toEmail.length === 0}
              icon={<MailIcon aria-hidden="true" />}
              onClick={send}
              size="lg"
              type="button"
            >
              {t("{count, plural, =0 {Send emails} one {Email # person} other {Email # people}}", {
                count: toEmail.length,
              })}
            </Button>
          </BottomBarActions>
        </BottomBar>
      )}
      {printing && (
        <PrintCards
          language={locale}
          cards={printing}
          onDone={() => setPrinting(null)}
          school={school}
          title={t("Your code to join. Cut along the lines.")}
        />
      )}
    </>
  );
}
