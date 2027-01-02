"use client";

import { Textarea } from "@zoonk/ui/components/textarea";
import { useState } from "react";
import { LabeledField } from "./labeled-field";

export function WhyField({ required }: { required: boolean }) {
  const [why, setWhy] = useState("");

  return (
    <LabeledField label={required ? "Why" : "Why (optional)"}>
      {(id) => (
        <Textarea
          id={id}
          name="why"
          onChange={(event) => setWhy(event.target.value)}
          required={required}
          value={why}
        />
      )}
    </LabeledField>
  );
}
