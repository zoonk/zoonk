"use client";

import { Input } from "@zoonk/ui/components/input";
import { Label } from "@zoonk/ui/components/label";
import { Textarea } from "@zoonk/ui/components/textarea";
import { useId } from "react";

/** One thing a company's team writes: a line of its page, or a job's address. */
export function TextField({
  isAddress = false,
  isLong = false,
  label,
  maxLength,
  onChange,
  placeholder,
  value,
}: {
  isAddress?: boolean;
  isLong?: boolean;
  label: string;
  maxLength: number;
  onChange: (value: string) => void;
  placeholder?: string;
  value: string;
}) {
  const id = useId();

  const field = {
    autoComplete: "off",
    id,
    maxLength,
    onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      onChange(event.target.value),
    placeholder,
    value,
    ...(isAddress && { autoCapitalize: "none", inputMode: "url" as const, spellCheck: false }),
  };

  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>{label}</Label>
      {isLong ? <Textarea {...field} /> : <Input {...field} />}
    </div>
  );
}
