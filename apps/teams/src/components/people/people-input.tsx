import { Input } from "@zoonk/ui/components/input";
import { useExtracted } from "next-intl";

/** Where somebody types the name of whoever they're after. */
export function PeopleInput({
  onSearch,
  ...props
}: Pick<React.ComponentProps<typeof Input>, "aria-busy" | "className" | "value"> & {
  onSearch: (words: string) => void;
}) {
  const t = useExtracted();
  const label = t("Search people");

  return (
    <Input
      {...props}
      aria-label={label}
      onChange={(event) => onSearch(event.target.value)}
      placeholder={label}
      type="search"
    />
  );
}
