import { Field, FieldLabel } from "@zoonk/ui/components/field";
import { cn } from "@zoonk/ui/lib/utils";
import { useId } from "react";

/** A field's name over it, and at the end of that line what follows from what's typed. */
export function LabeledField({
  children,
  className,
  label,
  note,
}: {
  children: (id: string) => React.ReactNode;
  className?: string;
  label: string;
  note?: string | null;
}) {
  const id = useId();

  return (
    <Field className={cn("gap-1.5", className)}>
      <div className="flex items-baseline justify-between gap-3">
        <FieldLabel htmlFor={id}>{label}</FieldLabel>
        {note && <span className="text-muted-foreground text-xs">{note}</span>}
      </div>
      {children(id)}
    </Field>
  );
}
