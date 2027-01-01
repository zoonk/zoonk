import { CompanyMark } from "@zoonk/ui/components/company-mark";
import { getReadableInk } from "@zoonk/ui/lib/hex-color";

/**
 * A school's own mark, or its initials on its color, in letters everybody can read whatever color it picked. `isNamed`
 * says whose it is where no name is beside it.
 */
export function SchoolCrest({
  className,
  isNamed = false,
  school,
}: {
  className?: string;
  isNamed?: boolean;
  /** Null before it's known. */
  school: { color: string | null; crestUrl: string | null; name: string } | null | undefined;
}) {
  const { color = null, crestUrl = null, name = "" } = school ?? {};

  return (
    <span className="contents">
      <CompanyMark
        className={className}
        color={color}
        ink={color ? getReadableInk(color) : undefined}
        logo={crestUrl}
        name={name}
      />
      {isNamed && <span className="sr-only">{name}</span>}
    </span>
  );
}
