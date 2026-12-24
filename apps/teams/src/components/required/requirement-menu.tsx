"use client";

import { useTakeOff } from "@/components/courses/take-off";
import { useGive } from "@/components/give/give";
import { MoreMenu } from "@/components/more-menu";
import { getRequiredPath } from "@/lib/required-paths";
import { DropdownMenuItem } from "@zoonk/ui/components/dropdown-menu";
import { useExtracted } from "next-intl";

/** What's done less often to a training a law asks for, or that the company added. */
export function RequirementMenu({
  company,
  course,
  give: from,
  today,
}: {
  company: string;
  course: Parameters<typeof useTakeOff>[0]["course"];
  /** What the sheet that gives it to more people starts from, once some have it. */
  give?: Parameters<typeof useGive>[0]["from"];
  today: Date;
}) {
  const t = useExtracted();
  const give = useGive({ company, from: from ?? {}, today });
  const takeOff = useTakeOff({ back: getRequiredPath(company), company, course });

  return (
    <>
      <MoreMenu>
        {from && (
          <DropdownMenuItem onClick={give.press}>
            {t({
              description: "Gives a course to people or teams at work. The next step asks who.",
              message: "Give it to…",
            })}
          </DropdownMenuItem>
        )}
        <DropdownMenuItem onClick={takeOff.press}>{takeOff.label}</DropdownMenuItem>
      </MoreMenu>
      {give.sheet}
      {takeOff.sheet}
    </>
  );
}
