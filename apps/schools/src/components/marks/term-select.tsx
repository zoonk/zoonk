import { NativeSelect, NativeSelectOption } from "@zoonk/ui/components/native-select";

/** Which term a page is about. */
export function TermSelect({
  isOpening,
  label,
  onPick,
  termKey,
  terms,
}: {
  /** The picked one is on its way. */
  isOpening?: boolean;
  label: string;
  onPick: (picked: { termKey: string }) => void;
  termKey: string;
  terms: readonly { key: string; name: string }[];
}) {
  return (
    <NativeSelect
      aria-busy={isOpening}
      aria-label={label}
      onChange={({ target }) => onPick({ termKey: target.value })}
      size="sm"
      value={termKey}
    >
      {terms.map(({ key, name }) => (
        <NativeSelectOption key={key} value={key}>
          {name}
        </NativeSelectOption>
      ))}
    </NativeSelect>
  );
}
