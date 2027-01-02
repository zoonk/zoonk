"use client";

import { changeEmailAction } from "@/lib/actions/company-actions";
import { EditTextDialog } from "@zoonk/learn/_components/edit-text-dialog";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { useExtracted } from "next-intl";

const MAX_EMAIL = 254;

export function ChangeEmail({
  company,
  onClose,
  person: { email, id: personId },
}: {
  company: string;
  onClose: () => void;
  person: { email: string; id: string };
}) {
  const t = useExtracted();

  const refusals: Readonly<Record<string, string>> = {
    alreadyIn: t({
      description: "Somebody's email can't be changed anymore, since they logged in with it.",
      message: "They logged in with it already.",
    }),
    notEmail: t("That isn’t an email."),
    ownersOnly: t("Only an owner can change an owner’s email."),
    taken: t("Somebody here has that email."),
  };

  return (
    <EditTextDialog
      label={t("Email")}
      maxLength={MAX_EMAIL}
      onClose={onClose}
      onSave={async (typed) => {
        const changed = await changeEmailAction(company, { email: typed, personId });
        const refusal = changed.status === "refused" ? refusals[changed.reason] : undefined;

        if (refusal) {
          showErrorToast(refusal);
          return false;
        }

        if (changed.status !== "ready") {
          throw new Error(`Couldn't change an email: ${changed.status}`);
        }

        return true;
      }}
      title={t({
        description: "Menu item: puts right the email of somebody who never logged in.",
        message: "Change email",
      })}
      value={email}
    />
  );
}
