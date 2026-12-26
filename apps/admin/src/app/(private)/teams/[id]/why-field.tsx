"use client";

import { LabeledField } from "@/components/contracts/labeled-field";
import { Textarea } from "@zoonk/ui/components/textarea";
import { useState } from "react";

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
