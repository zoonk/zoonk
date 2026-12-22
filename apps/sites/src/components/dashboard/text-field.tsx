"use client";

import { Input } from "@zoonk/ui/components/input";
import { Label } from "@zoonk/ui/components/label";
import { Textarea } from "@zoonk/ui/components/textarea";
import { useId } from "react";

/** One line of a company's page, as its team writes it. */
export function TextField({
  isLong = false,
  label,
  maxLength,
  onChange,
  value,
}: {
  isLong?: boolean;
  label: string;
  maxLength: number;
  onChange: (value: string) => void;
  value: string;
}) {
  const id = useId();

  const field = {
    autoComplete: "off",
    id,
    maxLength,
    onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      onChange(event.target.value),
    value,
  };

  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>{label}</Label>
      {isLong ? <Textarea {...field} /> : <Input {...field} />}
    </div>
  );
}
