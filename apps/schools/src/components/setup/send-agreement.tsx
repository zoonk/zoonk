"use client";

import { FormSheet } from "@/components/app/form-sheet";
import { TextField } from "@/components/app/text-field";
import { sendAgreementAction } from "@/lib/access-actions";
import { useChange } from "@/lib/use-change";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { Button } from "@zoonk/ui/components/button";
import { showErrorToast, showSuccessToast } from "@zoonk/ui/components/toast";
import { useExtracted } from "next-intl";
import { useState } from "react";

const MAX_LENGTH = 120;

/** For a teacher who can't say yes for the school: whoever can gets an invitation that opens this step. */
export function SendAgreement({ next, schoolId }: { next: string; schoolId: string }) {
  const t = useExtracted();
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
          showSuccessToast(
            t({
              description: "[sent-to-person] The contract left for whoever signs it.",
              message: "Sent to {name}",
              values: { name: name.trim() },
            }),
          );
        }

        router.push(next);
      },
    });

  return (
    <>
      <Button size="xl" onClick={() => setIsOpen(true)} type="button" variant="outline">
        {t("Someone else")}
      </Button>
      <FormSheet
        action={t({ description: "Sends an email.", message: "Send" })}
        busy={pending}
        canSave={name.trim() !== "" && email.trim() !== ""}
        onClose={() => setIsOpen(false)}
        onSubmit={send}
        open={isOpen}
        title={t("Who can say yes for your school?")}
      >
        <TextField
          autoComplete="off"
          label={t("Their name")}
          maxLength={MAX_LENGTH}
          onChange={setName}
          required
          value={name}
        />
        <TextField
          autoComplete="off"
          label={t("Their email")}
          onChange={setEmail}
          required
          type="email"
          value={email}
        />
      </FormSheet>
    </>
  );
}
