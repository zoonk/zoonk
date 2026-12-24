"use client";

import { FormSheet } from "@/components/app/form-sheet";
import { Input } from "@zoonk/ui/components/input";
import { useExtracted } from "next-intl";
import { useState } from "react";

const MAX_WHY = 300;

/** Why something in a closed term changes. It goes in the history with what it was and what it is. */
export function ReasonSheet({
  onClose,
  onGiven,
}: {
  onClose: () => void;
  onGiven: (why: string) => void;
}) {
  const t = useExtracted();
  const [why, setWhy] = useState("");
  const title = t("This term is closed. Why change it?");

  return (
    <FormSheet
      action={t({
        description: "[button] Goes on with a change to a term that's closed.",
        message: "Change it",
      })}
      busy={false}
      canSave={why.trim() !== ""}
      onClose={onClose}
      onSubmit={() => onGiven(why.trim())}
      title={title}
    >
      <Input
        aria-label={title}
        maxLength={MAX_WHY}
        onChange={({ target }) => setWhy(target.value)}
        value={why}
      />
    </FormSheet>
  );
}
