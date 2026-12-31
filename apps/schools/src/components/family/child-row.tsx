import { getChildPath } from "@/lib/family-paths";
import { type FamilyChild } from "@zoonk/core/schools/families/list-children";
import { PersonFace } from "@zoonk/learn/_components/person-face";
import { LearnLink } from "@zoonk/learn/learn-link";
import { ChevronRightIcon } from "lucide-react";
import { SchoolCrest } from "../class/school-crest";
import { type ShownSchool } from "./school-line";
import { TodayLine } from "./today-line";

/** One of a family's children: who, and whether they're at school. */
export function ChildRow({
  child: { fullName, id, name, today },
  school,
  timeZone,
}: {
  child: FamilyChild;
  /** For a family with children at more than one. */
  school: ShownSchool | null;
  timeZone: string;
}) {
  return (
    <LearnLink
      className="bg-muted/70 hover:bg-muted press focus-visible:ring-ring/50 flex min-w-0 items-center gap-4 rounded-xl p-4 outline-none focus-visible:ring-[3px]"
      data-slot="child-row"
      href={getChildPath(id)}
    >
      <PersonFace isNamed person={{ id, name: fullName }} size={64} />
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <h2 className="text-xl font-semibold tracking-tight wrap-anywhere">{name}</h2>
        <TodayLine timeZone={timeZone} today={today} />
      </span>
      {school && <SchoolCrest className="size-6" school={school} />}
      <ChevronRightIcon
        aria-hidden="true"
        className="text-muted-foreground size-5 shrink-0 rtl:-scale-x-100"
      />
    </LearnLink>
  );
}
