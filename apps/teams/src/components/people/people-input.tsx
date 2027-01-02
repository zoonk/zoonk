import { Input } from "@zoonk/ui/components/input";
import { useExtracted } from "next-intl";

export function PeopleInput({
  byEmail = false,
  onSearch,
  ...props
}: Pick<React.ComponentProps<typeof Input>, "aria-busy" | "className" | "value"> & {
  byEmail?: boolean;
  onSearch: (words: string) => void;
}) {
  const t = useExtracted();

  const label = byEmail
    ? t({
        description: "In a field that looks somebody up at a company.",
        message: "Name or email",
      })
    : t("Search people");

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
