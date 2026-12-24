"use client";

import { FormSheet } from "@/components/people/form-sheet";
import { sendAgreementAction } from "@/lib/access-actions";
import { useChange } from "@/lib/use-change";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { Button } from "@zoonk/ui/components/button";
import { Field, FieldLabel } from "@zoonk/ui/components/field";
import { Input } from "@zoonk/ui/components/input";
import { showErrorToast, showSuccessToast } from "@zoonk/ui/components/toast";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";

const MAX_LENGTH = 120;

/** For a teacher who can't say yes for the school: whoever can gets an invitation that opens this step. */
export function SendAgreement({ next, schoolId }: { next: string; schoolId: string }) {
  const t = useExtracted();
  const id = useId();
  const router = useRouter();
  const { change, pending } = useChange();
  const [isOpen, setIsOpen] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");

  const send = () =>
    change(() => sendAgreementAction({ email: email.trim(), name: name.trim(), schoolId }), {
      onDone: ({ unsent }) => {
        if (unsent.length > 0) {
          showErrorToast(t("We couldn’t email them. Try again from People, then Invite."));
        } else {
          showSuccessToast(t("Sent to {name}", { name: name.trim() }));
        }

        router.push(next);
      },
    });

  return (
    <>
      <Button
        className="self-start"
        onClick={() => setIsOpen(true)}
        type="button"
        variant="outline"
      >
        {t("Send it to the right person")}
      </Button>
      <FormSheet
        action={t({ description: "Sends an email.", message: "Send" })}
        busy={pending}
        canSave={name.trim() !== "" && email.trim() !== ""}
        onClose={() => setIsOpen(false)}
        onSave={send}
        open={isOpen}
        title={t("Who can say yes for your school?")}
      >
        <Field>
          <FieldLabel htmlFor={`${id}-name`}>{t("Their name")}</FieldLabel>
          <Input
            autoComplete="off"
            id={`${id}-name`}
            maxLength={MAX_LENGTH}
            onChange={(event) => setName(event.target.value)}
            required
            value={name}
          />
        </Field>
        <Field>
          <FieldLabel htmlFor={`${id}-email`}>{t("Their email")}</FieldLabel>
          <Input
            autoComplete="off"
            id={`${id}-email`}
            onChange={(event) => setEmail(event.target.value)}
            required
            type="email"
            value={email}
          />
        </Field>
      </FormSheet>
    </>
  );
}
