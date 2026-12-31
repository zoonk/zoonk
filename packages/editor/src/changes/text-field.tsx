"use client";

import { FieldError } from "@zoonk/ui/components/field";
import { Input } from "@zoonk/ui/components/input";
import { Label } from "@zoonk/ui/components/label";
import { Textarea } from "@zoonk/ui/components/textarea";
import { useId } from "react";
import { TheirChange } from "./their-change";

/** One thing a company's team writes: a line of its page, or a job's address. */
export function TextField({
  isAddress = false,
  isLong = false,
  label,
  maxLength,
  onChange,
  placeholder,
  problem,
  theirs,
  value,
}: {
  isAddress?: boolean;
  isLong?: boolean;
  label: string;
  maxLength: number;
  onChange: (value: string) => void;
  placeholder?: string;
  /** What's wrong with what's typed. */
  problem?: string;
  /** What someone else wrote here meanwhile. */
  theirs?: React.ComponentProps<typeof TheirChange> | false;
  value: string;
}) {
  const id = useId();

  const field = {
    "aria-describedby": problem ? `${id}-problem` : undefined,
    "aria-invalid": problem ? true : undefined,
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
      {problem && <FieldError id={`${id}-problem`}>{problem}</FieldError>}
      {theirs && <TheirChange {...theirs} />}
    </div>
  );
}
