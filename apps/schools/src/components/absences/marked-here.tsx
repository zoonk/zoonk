import { getRollPath } from "@/lib/school-paths";
import { type WaitingAbsence } from "@zoonk/core/schools/absences/list-absences";
import { LearnLink } from "@zoonk/learn/learn-link";
import { buttonVariants } from "@zoonk/ui/components/button";
import { TriangleAlertIcon } from "lucide-react";
import { useExtracted } from "next-intl";

/** The attendance that has the child here today. */
export type HereToday = NonNullable<WaitingAbsence["here"]>;

/** The class says one thing and the family another, so somebody sees to that attendance. */
export function MarkedHere({
  here: { classId, className, slot },
  name,
  today,
}: {
  here: HereToday;
  name: string;
  today: string;
}) {
  const t = useExtracted();

  return (
    <div className="bg-kind-review/15 flex flex-col items-start gap-3 rounded-xl p-5">
      <p className="flex gap-2.5">
        <TriangleAlertIcon aria-hidden="true" className="text-warning-text size-5 shrink-0" />
        {t({
          description:
            "A family said their child won't be at school, and a class has the child in the room.",
          message: "{class} marked {name} here today.",
          values: { class: className, name },
        })}
      </p>
      <LearnLink
        className={buttonVariants({ variant: "outline" })}
        href={getRollPath({ classId, day: today, slot })}
      >
        {t("Attendance")}
      </LearnLink>
    </div>
  );
}
