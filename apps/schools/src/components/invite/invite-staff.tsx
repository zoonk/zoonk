"use client";

import { useJobWords } from "@/components/people/use-job-words";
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
import { PersonFace } from "@zoonk/learn/_components/person-face";
import { useFormatMomentDate } from "@zoonk/learn/_utils/iso-date";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { type CardSchool, type CardToPrint } from "@zoonk/print/print-cards";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { FactSegments } from "@zoonk/ui/components/fact-segments";
import { Input } from "@zoonk/ui/components/input";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { MailIcon, PrinterIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type z } from "zod";
import { CardsToPrint } from "./invitation-cards";
import { useSaySent } from "./use-say-sent";

type Staff = z.output<typeof seeStaffToInvite.output>[number];

export const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/u;

export function toInvitationCard({
  code,
  detail,
  link,
  locale,
  name,
}: {
  code: string;
  detail?: string;
  link: string;
  /** What the card is printed in, and so what its page opens in. */
  locale: SupportedLocale;
  name: string;
}): CardToPrint {
  return {
    address: `${location.host}/join`,
    code: showCode(code),
    detail,
    name,
    // After the `#`, so no server ever writes down what opens it.
    scans: `${location.origin}/${locale}/join#${link}`,
  };
}

/** Once their invitation is out, there's no address to type until somebody asks to send it again. */
function StaffRow({
  email,
  isAgain,
  onAgain,
  onEmail,
  person: { jobs, name, personId, until },
}: {
  email: string;
  isAgain: boolean;
  onAgain: () => void;
  onEmail: (email: string) => void;
  person: Staff;
}) {
  const t = useExtracted();
  const nameJobs = useJobWords();
  const formatDay = useFormatMomentDate();

  return (
    <ListRow className="flex-col items-stretch gap-y-1 pb-3 sm:flex-row sm:items-center sm:pb-0">
      <div className="flex min-w-0 flex-1 items-center gap-3.5">
        <PersonFace isNamed person={{ id: personId, name }} />
        <ListRowContent className="py-2.5">
          <ListRowTitle>{name}</ListRowTitle>
          <ListRowDescription>
            <FactSegments
              facts={[
                ...nameJobs(jobs),
                until && t("Invited until {day}", { day: formatDay(until) }),
              ]}
            />
          </ListRowDescription>
        </ListRowContent>
      </div>
      {until && !isAgain ? (
        <Button
          className="self-start sm:self-center"
          edge="start"
          onClick={onAgain}
          type="button"
          variant="ghost"
        >
          {t("Invite again")}
        </Button>
      ) : (
        <Input
          aria-label={t("Email of {name}", { name })}
          autoComplete="off"
          autoFocus={isAgain}
          className="sm:w-72"
          id={personId}
          inputMode="email"
          onChange={(event) => onEmail(event.target.value)}
          placeholder={t({ description: "An empty box for an email address.", message: "Email" })}
          type="email"
          value={email}
        />
      )}
    </ListRow>
  );
}

/** Everyone who works here and can't get in yet: by email, or on paper for the staff room. */
export function InviteStaff({
  school,
  schoolId,
  staff,
}: {
  school: CardSchool;
  schoolId: string;
  staff: readonly Staff[];
}) {
  const t = useExtracted();
  const { change, pending } = useChange();
  const saySent = useSaySent();
  const locale = useAppLocale();
  const [printing, setPrinting] = useState<CardToPrint[] | null>(null);

  /** Only what was typed here, so somebody added to the list meanwhile takes nothing away. */
  const [typed, setTyped] = useState<Partial<Record<string, string>>>({});
  const getEmail = ({ emails, personId }: Staff) => typed[personId] ?? emails[0] ?? "";

  /** Who was invited and is written to once more, because somebody pressed for it. */
  const [again, setAgain] = useState<readonly string[]>([]);

  const toEmail = staff.flatMap((person) => {
    const { personId, until } = person;
    const email = getEmail(person).trim();
    const isAsked = !until || again.includes(personId);
    return isAsked && EMAIL.test(email) ? [{ email, personId }] : [];
  });

  const send = () =>
    change(() => emailInvitationsAction({ people: toEmail, schoolId }), {
      onDone: (sent) => {
        setAgain([]);
        saySent(sent);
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
          setPrinting(invited.map((invitation) => toInvitationCard({ ...invitation, locale })));
        },
      },
    );

  return (
    <>
      <ListGroup>
        {staff.map((person) => (
          <StaffRow
            email={getEmail(person)}
            isAgain={again.includes(person.personId)}
            key={person.personId}
            onAgain={() => setAgain([...again, person.personId])}
            onEmail={(email) => setTyped({ ...typed, [person.personId]: email })}
            person={person}
          />
        ))}
      </ListGroup>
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
      <CardsToPrint
        cards={printing}
        onDone={() => setPrinting(null)}
        school={school}
        title={t("Your code to join. Cut along the lines.")}
      />
    </>
  );
}
