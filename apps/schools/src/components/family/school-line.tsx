import { CompanyMark } from "@zoonk/ui/components/company-mark";
import { FactSegments } from "@zoonk/ui/components/fact-segments";
import { cn } from "@zoonk/ui/lib/utils";

export type ShownSchool = {
  color: string | null;
  crestUrl: string | null;
  id: string;
  name: string;
};

/** Whose school a page or a row is about, for a family with children in several and whoever also works at one. */
export function SchoolLine({
  className,
  isInRow = false,
  school,
}: {
  /** The child's class there. */
  className?: string | null;
  /** Under a row's title, as small as its other lines. */
  isInRow?: boolean;
  school: ShownSchool | undefined;
}) {
  return (
    <span
      className={cn(
        "text-muted-foreground flex min-w-0 items-start gap-1.5",
        isInRow ? "text-xs" : "text-sm",
      )}
    >
      {school && (
        <CompanyMark
          className={isInRow ? "size-5" : "size-6"}
          color={school.color}
          logo={school.crestUrl}
          name={school.name}
        />
      )}
      <span className="min-w-0 wrap-break-word">
        <FactSegments facts={[className, school?.name]} />
      </span>
    </span>
  );
}
