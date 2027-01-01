import { PickSelect } from "../look/pick-select";

/** Which term a page is about. */
export function TermSelect({
  onPick,
  termKey,
  terms,
  ...props
}: Pick<React.ComponentProps<typeof PickSelect>, "isOpening" | "label"> & {
  onPick: (picked: { termKey: string }) => void;
  termKey: string;
  terms: readonly { key: string; name: string }[];
}) {
  return (
    <PickSelect
      {...props}
      onPick={(key) => onPick({ termKey: key })}
      options={terms}
      value={termKey}
    />
  );
}
