import { CompanyMark } from "@zoonk/ui/components/company-mark";

/** Whose page a full screen is, where there's no menu to say it. */
export function CompanyName({
  color,
  logo,
  name,
}: {
  color?: string | null;
  logo?: string | null;
  name: string;
}) {
  return (
    <span className="flex min-w-0 items-center gap-2.5">
      <CompanyMark className="size-7" color={color} logo={logo} name={name} />
      <span className="truncate text-sm font-semibold">{name}</span>
    </span>
  );
}
