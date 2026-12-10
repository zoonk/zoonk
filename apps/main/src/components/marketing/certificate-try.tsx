"use client";

import { CertificateDrawing } from "@zoonk/learn/certificates/certificate-drawing";
import { Input } from "@zoonk/ui/components/input";
import { useId, useState } from "react";

/**
 * A certificate with the visitor's own name on it, drawn as they type. Nothing is sent: the name
 * stays on the page.
 */
export function CertificateTry({
  date,
  example,
  label,
  title,
}: {
  date: string;
  /** The example name the sheet shows until the visitor types theirs. */
  example: string;
  /** The field's label, such as "Your name". */
  label: string;
  title: string;
}) {
  const id = useId();
  const [name, setName] = useState("");
  const shown = name.trim() || example;

  return (
    <div className="flex w-full max-w-136 flex-col gap-4 pb-6 sm:pb-10">
      <CertificateDrawing
        className="rounded-xl shadow-lg"
        date={date}
        label={`${shown} · ${title} · ${date}`}
        name={shown}
        title={title}
      />
      <div className="bg-background flex flex-col gap-1.5 rounded-xl p-3 shadow-sm">
        <label className="text-muted-foreground text-sm font-medium" htmlFor={id}>
          {label}
        </label>
        <Input
          autoComplete="name"
          id={id}
          maxLength={60}
          onChange={(event) => setName(event.target.value)}
          placeholder={example}
          value={name}
        />
      </div>
    </div>
  );
}
