"use client";

import { FormSheet } from "@/components/app/form-sheet";
import { useRelationName } from "@/components/people/role-name";
import { askForAdultAction, askNewContactAction, passNewContactAction } from "@/lib/family-actions";
import { useChange } from "@/lib/use-change";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { Field, FieldLabel } from "@zoonk/ui/components/field";
import { Input } from "@zoonk/ui/components/input";
import { NativeSelect, NativeSelectOption } from "@zoonk/ui/components/native-select";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useId, useState, useTransition } from "react";
import { CodeBoxes } from "./family-code";

const RELATIONS = [
  "mother",
  "father",
  "grandmother",
  "grandfather",
  "aunt",
  "uncle",
  "guardian",
] as const;

/** A new phone or address: typed, then proved with the code that arrives there. */
export function AddContact({
  onClose,
  personId,
  schoolId,
}: {
  onClose: () => void;
  personId: string;
  schoolId: string;
}) {
  const t = useExtracted();
  const router = useRouter();
  const field = useId();
  const [address, setAddress] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [problem, setProblem] = useState<"failed" | "gone" | "tooMany" | "wrong" | null>(null);
  const [isSending, startSending] = useTransition();
  const to = { address, personId, schoolId };

  const ask = () =>
    startSending(async () => {
      const { data } = await safeAsync(() => askNewContactAction(to));

      if (data?.status === "sent") {
        setSentTo(data.sentTo);
        return;
      }

      const words: Partial<Record<string, string>> = {
        cantReach: t("We can’t send a code there yet. Ask the school’s office to add it."),
        tooMany: t("Too many tries today. Try again tomorrow."),
        unreadable: t("Write an email address, or a phone with its area code."),
      };

      showErrorToast(words[data?.status ?? ""] ?? t("That didn’t work. Try again."));
    });

  const pass = (code: string) =>
    startSending(async () => {
      const { data } = await safeAsync(() => passNewContactAction({ ...to, code }));

      if (data?.status === "ready") {
        onClose();
        router.refresh();
      } else if (
        data?.status === "gone" ||
        data?.status === "tooMany" ||
        data?.status === "wrong"
      ) {
        setProblem(data.status);
      } else {
        setProblem("failed");
      }
    });

  return (
    <FormSheet
      action={sentTo ? t("Send a new code") : t("Send me a code")}
      busy={isSending}
      canSave={address.trim() !== ""}
      onClose={onClose}
      onSubmit={ask}
      title={
        sentTo
          ? t("Type the code we sent to {address}", { address: sentTo })
          : t("Add a way to reach you")
      }
    >
      {sentTo ? (
        <CodeBoxes busy={isSending} onTyped={pass} problem={problem} />
      ) : (
        <Field>
          <FieldLabel htmlFor={field}>{t("Email or phone")}</FieldLabel>
          <Input
            autoComplete="email"
            autoFocus
            id={field}
            onChange={(event) => setAddress(event.target.value)}
            value={address}
          />
        </Field>
      )}
    </FormSheet>
  );
}

/** Someone the office says yes to first. */
export function AddAdult({ onClose, personId }: { onClose: () => void; personId: string }) {
  const t = useExtracted();
  const nameRelation = useRelationName();
  const [given, family, is] = [useId(), useId(), useId()];
  const [givenName, setGivenName] = useState("");
  const [familyName, setFamilyName] = useState("");
  const [relation, setRelation] = useState<string>("grandmother");

  const { change, pending } = useChange({
    tooMany: t("The office still has to answer what you asked before."),
  });

  return (
    <FormSheet
      action={t("Ask the office")}
      busy={pending}
      canSave={givenName.trim() !== ""}
      onClose={onClose}
      onSubmit={() =>
        change(() => askForAdultAction({ ask: { familyName, givenName, relation }, personId }), {
          onDone: onClose,
        })
      }
      title={t("Someone else who can pick them up")}
    >
      <div className="grid grid-cols-2 gap-3">
        <Field>
          <FieldLabel htmlFor={given}>{t("First name")}</FieldLabel>
          <Input
            autoFocus
            id={given}
            onChange={(event) => setGivenName(event.target.value)}
            value={givenName}
          />
        </Field>
        <Field>
          <FieldLabel htmlFor={family}>{t("Last name")}</FieldLabel>
          <Input
            id={family}
            onChange={(event) => setFamilyName(event.target.value)}
            value={familyName}
          />
        </Field>
      </div>
      <Field>
        <FieldLabel htmlFor={is}>{t("Who they are to the child")}</FieldLabel>
        <NativeSelect
          id={is}
          onChange={(event) => setRelation(event.target.value)}
          value={relation}
        >
          {RELATIONS.map((one) => (
            <NativeSelectOption key={one} value={one}>
              {nameRelation(one)}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </Field>
    </FormSheet>
  );
}
