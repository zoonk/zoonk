import { Field, FieldLabel } from "@zoonk/ui/components/field";
import { NativeSelect, NativeSelectOption } from "@zoonk/ui/components/native-select";
import { useId } from "react";

export function ClassSelect({
  classes,
  classId,
  label,
  onPick,
}: {
  classes: readonly { id: string; name: string }[];
  classId: string;
  label: string;
  onPick: (classId: string) => void;
}) {
  const id = useId();

  return (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <NativeSelect id={id} onChange={(event) => onPick(event.target.value)} value={classId}>
        {classes.map((one) => (
          <NativeSelectOption key={one.id} value={one.id}>
            {one.name}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </Field>
  );
}
