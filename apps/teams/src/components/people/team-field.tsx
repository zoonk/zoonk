import { Field, FieldLabel } from "@zoonk/ui/components/field";
import { NativeSelect, NativeSelectOption } from "@zoonk/ui/components/native-select";
import { useId } from "react";

/** Picks one of a company's teams. */
export function TeamField({
  children,
  label,
  onChange,
  teams,
  value,
}: {
  /** A first choice that's no team. */
  children?: React.ReactNode;
  label: string;
  onChange: (teamId: string) => void;
  teams: readonly { id: string; name: string }[];
  value: string;
}) {
  const id = useId();

  return (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <NativeSelect id={id} onChange={(event) => onChange(event.target.value)} value={value}>
        {children}
        {teams.map((team) => (
          <NativeSelectOption key={team.id} value={team.id}>
            {team.name}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </Field>
  );
}
