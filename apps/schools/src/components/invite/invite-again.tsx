"use client";

import { FormSheet } from "@/components/app/form-sheet";
import { TextField } from "@/components/app/text-field";
import { emailInvitationsAction } from "@/lib/access-actions";
import { useChange } from "@/lib/use-change";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { useFormatMomentDate } from "@zoonk/learn/_utils/iso-date";
import { Button } from "@zoonk/ui/components/button";
import { MailIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { EMAIL } from "./invite-staff";
import { useSaySent } from "./use-say-sent";

/** On the page of somebody who works here and can't get in yet. */
export function InviteAgain({
  emails,
  personId,
  schoolId,
  until,
}: {
  /** Where the school knows them. */
  emails: readonly string[];
  personId: string;
  schoolId: string;
  /** When the invitation they have ends. */
  until: string | null;
}) {
  const t = useExtracted();
  const formatDay = useFormatMomentDate();
  const saySent = useSaySent();
  const { change, pending } = useChange();
  const [isOpen, setIsOpen] = useState(false);
  const [email, setEmail] = useState(emails[0] ?? "");
  const address = email.trim();

  const send = () =>
    change(() => emailInvitationsAction({ people: [{ email: address, personId }], schoolId }), {
      onDone: (done) => {
        saySent(done);
        setIsOpen(false);
      },
    });

  return (
    <>
      <ListGroup>
        <ListRow className="items-center">
          <ListRowIcon>
            <MailIcon aria-hidden="true" />
          </ListRowIcon>
          <ListRowContent className={until ? "py-2.5" : undefined}>
            <ListRowTitle>{t("Hasn’t joined yet")}</ListRowTitle>
            {until && (
              <ListRowDescription>
                {t("Invited until {day}", { day: formatDay(until) })}
              </ListRowDescription>
            )}
          </ListRowContent>
          <Button onClick={() => setIsOpen(true)} size="sm" type="button" variant="outline">
            {until
              ? t("Invite again")
              : t({ description: "Emails an invitation to one person.", message: "Invite" })}
          </Button>
        </ListRow>
      </ListGroup>
      <FormSheet
        action={t({ description: "Emails an invitation to one person.", message: "Invite" })}
        busy={pending}
        canSave={EMAIL.test(address)}
        onClose={() => setIsOpen(false)}
        onSubmit={send}
        open={isOpen}
        title={t({ description: "Emails an invitation to one person.", message: "Invite" })}
      >
        <TextField
          autoComplete="off"
          autoFocus
          label={t({ description: "An empty box for an email address.", message: "Email" })}
          onChange={setEmail}
          required
          type="email"
          value={email}
        />
      </FormSheet>
    </>
  );
}
