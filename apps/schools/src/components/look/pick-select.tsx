import { NativeSelect, NativeSelectOption } from "@zoonk/ui/components/native-select";

/** What a page is about, where it's one of a few alike: a term, a month, a test. */
export function PickSelect<Key extends string>({
  isOpening,
  label,
  onPick,
  options,
  value,
}: {
  /** The picked one is on its way. */
  isOpening?: boolean;
  label: string;
  onPick: (key: Key) => void;
  options: readonly { key: Key; name: string }[];
  value: Key;
}) {
  return (
    <NativeSelect
      aria-busy={isOpening}
      aria-label={label}
      className="max-w-full"
      onChange={({ target }) => {
        const picked = options.find(({ key }) => key === target.value);

        if (picked) {
          onPick(picked.key);
        }
      }}
      size="sm"
      value={value}
    >
      {options.map(({ key, name }) => (
        <NativeSelectOption key={key} value={key}>
          {name}
        </NativeSelectOption>
      ))}
    </NativeSelect>
  );
}
