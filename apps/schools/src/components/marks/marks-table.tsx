"use client";

import { PersonFace } from "@zoonk/learn/_components/person-face";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { StudentNumber } from "../class/student-number";
import { type GradeStudent } from "./sheet-view";

/** Names that stay at the start while the columns go by under them. */
const STICKY = "bg-background sticky inset-s-0 z-10 pe-3 text-start";
const HEAD = "text-muted-foreground px-2 text-end text-xs font-medium whitespace-nowrap";

export function MarksHead(props: React.ComponentProps<"th">) {
  return <th className={HEAD} scope="col" {...props} />;
}

function NameCell({ student: { hasLeft, name, number, personId } }: { student: GradeStudent }) {
  const t = useExtracted();

  return (
    <th
      className={cn(STICKY, "h-14 max-w-40 font-medium sm:max-w-64")}
      scope="row"
      title={name.full}
    >
      <span className="flex items-center gap-2.5">
        <PersonFace isNamed size={34} person={{ id: personId, name: name.full }} />
        {number !== null && <StudentNumber number={number} />}
        <span className="truncate">{name.full}</span>
      </span>
      {hasLeft && <span className="sr-only">{t("Left the class")}</span>}
    </th>
  );
}

/** A class down the side and its marks across. Whoever left stays, in gray. */
export function MarksTable({
  children,
  head,
  label,
  picker,
  ref,
  students,
}: {
  /** One student's cells, after their name. */
  children: (student: GradeStudent) => React.ReactNode;
  head: React.ReactNode;
  label: string;
  /** Which term is shown, over the names. */
  picker: React.ReactNode;
  ref?: React.Ref<HTMLDivElement>;
  students: readonly GradeStudent[];
}) {
  return (
    <div
      aria-label={label}
      className="scroll-fade-x -mx-(--page-gutter) overflow-x-auto px-(--page-gutter) [--scroll-fade-s-size:0px]"
      ref={ref}
      role="group"
    >
      <table className="w-full border-separate border-spacing-0 text-sm tabular-nums">
        <thead>
          <tr className="*:border-b">
            {/* As tall with a column picked as without one, so picking it moves no name. */}
            <th className={cn(STICKY, "h-11 font-normal portrait:max-md:h-15")} scope="col">
              {picker}
            </th>
            {head}
          </tr>
        </thead>
        <tbody>
          {students.map((student) => (
            <tr
              className={cn("*:border-b", student.hasLeft && "text-muted-foreground")}
              key={student.enrollmentId}
            >
              <NameCell student={student} />
              {children(student)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
