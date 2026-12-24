import { CompanyMark } from "@zoonk/ui/components/company-mark";

export type ShownSchool = {
  color: string | null;
  crestUrl: string | null;
  id: string;
  name: string;
};

/** Whose school a row is about, for a family with children in several. Its name is for who can't see the mark. */
export function SchoolLine({
  className,
  school,
}: {
  /** The child's class there. */
  className?: string | null;
  school: ShownSchool | undefined;
}) {
  return (
    <span className="text-muted-foreground flex min-w-0 items-center gap-1.5 text-sm">
      {school && (
        <>
          <CompanyMark
            className="size-4.5"
            color={school.color}
            isTiny
            logo={school.crestUrl}
            name={school.name}
          />
          <span className="sr-only">{school.name}</span>
        </>
      )}
      <span className="truncate">{className ?? school?.name}</span>
    </span>
  );
}
