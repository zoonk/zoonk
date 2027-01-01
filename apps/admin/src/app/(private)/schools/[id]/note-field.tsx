"use client";

import { LabeledField } from "@/components/contracts/labeled-field";
import { Textarea } from "@zoonk/ui/components/textarea";
import { useState } from "react";

/** What one of us writes down beside an answer, which nobody outside our team reads. */
export function NoteField({ label }: { label: string }) {
  const [note, setNote] = useState("");

  return (
    <LabeledField label={label}>
      {(id) => (
        <Textarea
          id={id}
          name="note"
          onChange={(event) => setNote(event.target.value)}
          required
          value={note}
        />
      )}
    </LabeledField>
  );
}
