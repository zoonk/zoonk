"use client";

import { useTakeOff } from "@/components/courses/take-off";
import { useGive } from "@/components/give/give";
import { MoreMenu } from "@/components/more-menu";
import { getRequiredPath } from "@/lib/required-paths";
import { DropdownMenuItem } from "@zoonk/ui/components/dropdown-menu";
import { ArchiveIcon, UserPlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";

export function RequirementMenu({
  company,
  course,
  give: from,
  today,
}: {
  company: string;
  course: Parameters<typeof useTakeOff>[0]["course"];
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
            <UserPlusIcon aria-hidden="true" />
            {t({
              description: "Gives a course to people or teams at work. The next step asks who.",
              message: "Give it to…",
            })}
          </DropdownMenuItem>
        )}
        <DropdownMenuItem onClick={takeOff.press}>
          <ArchiveIcon aria-hidden="true" />
          {takeOff.label}
        </DropdownMenuItem>
      </MoreMenu>
      {give.sheet}
      {takeOff.sheet}
    </>
  );
}
