"use client";

import { TextField } from "@/components/app/text-field";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { QuestionForm } from "./question-form";

const MAX_LENGTH = 80;

/**
 * The one sentence they agree to. Its version is `ADMISSION_VERSIONS` in core: change it with these words. Where every
 * student is a grown-up it says nothing of an age.
 */
export function AgreeStep({
  busy,
  from,
  name: ownName,
  onBack,
  onSend,
}: {
  busy: boolean;
  /** Null where everyone who studies is a grown-up. */
  from: number | null;
  name: string;
  onBack: () => void;
  onSend: (name: string) => void;
}) {
  const t = useExtracted();
  const [name, setName] = useState(ownName);

  return (
    <QuestionForm
      action={t("I agree")}
      busy={busy}
      canSend={name.trim() !== ""}
      kind="records"
      onBack={onBack}
      onSend={() => onSend(name.trim())}
      title={
        from === null
          ? t({
              description: "What a university teacher agrees to before their students log in.",
              message: "My school lets me use Zoonk with my students.",
            })
          : t({
              description: "What a teacher agrees to before their students log in.",
              message:
                "My students are {age, number} or older, and my school lets me use Zoonk with them.",
              values: { age: from },
            })
      }
    >
      <TextField
        autoComplete="name"
        label={t("Full name")}
        maxLength={MAX_LENGTH}
        onChange={setName}
        required
        value={name}
      />
    </QuestionForm>
  );
}
