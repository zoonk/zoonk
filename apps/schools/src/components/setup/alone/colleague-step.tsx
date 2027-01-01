"use client";

import { TextField } from "@/components/app/text-field";
import { FieldGroup } from "@zoonk/ui/components/field";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { QuestionForm } from "./question-form";

const MAX_LENGTH = 120;

export type Colleague = { email: string; name: string };

/** A student who asks for an adult always has two who hear it, so one of them may be away. */
export function ColleagueStep({
  busy,
  onBack,
  onSend,
  problem,
  start,
}: {
  busy: boolean;
  onBack: () => void;
  onSend: (colleague: Colleague) => void;
  /** Why the email can't be theirs. */
  problem: string | null;
  start: Colleague | null;
}) {
  const t = useExtracted();
  const [name, setName] = useState(start?.name ?? "");
  const [email, setEmail] = useState(start?.email ?? "");

  return (
    <QuestionForm
      action={t("Continue")}
      busy={busy}
      canSend={name.trim() !== "" && email.trim() !== ""}
      kind="helpers"
      line={t("We’ll email them to say yes. When a student asks for an adult, we tell you both.")}
      onBack={onBack}
      onSend={() => onSend({ email: email.trim(), name: name.trim() })}
      title={t("Who else at your school can students ask for?")}
    >
      <FieldGroup>
        <TextField
          autoComplete="off"
          autoFocus
          label={t("Their name")}
          maxLength={MAX_LENGTH}
          onChange={setName}
          required
          value={name}
        />
        <TextField
          autoComplete="off"
          label={t("Their email at school")}
          onChange={setEmail}
          problem={problem}
          required
          type="email"
          value={email}
        />
      </FieldGroup>
    </QuestionForm>
  );
}
