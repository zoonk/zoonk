import { CompanyMark } from "@zoonk/ui/components/company-mark";

/** A school's own mark, or its initials on its color. `isNamed` says whose it is where no name is beside it. */
export function SchoolCrest({
  className,
  isNamed = false,
  school: { color, crestUrl, name },
}: {
  className?: string;
  isNamed?: boolean;
  school: { color: string | null; crestUrl: string | null; name: string };
}) {
  return (
    <span className="contents">
      <CompanyMark className={className} color={color} logo={crestUrl} name={name} />
      {isNamed && <span className="sr-only">{name}</span>}
    </span>
  );
}
