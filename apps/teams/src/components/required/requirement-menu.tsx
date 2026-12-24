"use client";

import { useTakeOff } from "@/components/courses/take-off";
import { useGive } from "@/components/give/give";
import { getRequiredPath } from "@/lib/required-paths";
import { Button } from "@zoonk/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@zoonk/ui/components/dropdown-menu";
import { EllipsisIcon } from "lucide-react";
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
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              aria-label={t({
                description:
                  "[other-options] A menu or section of other options and links, like an app’s “More” menu.",
                message: "More",
              })}
              edge="end"
              icon={<EllipsisIcon aria-hidden="true" />}
              size="icon-bar"
              variant="ghost"
            />
          }
        />
        <DropdownMenuContent align="end">
          {from && (
            <DropdownMenuItem onClick={give.press}>
              {t({
                description: "Gives a course to people or teams at work. The next step asks who.",
                message: "Give it to…",
              })}
            </DropdownMenuItem>
          )}
          <DropdownMenuItem onClick={takeOff.press}>{takeOff.label}</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {give.sheet}
      {takeOff.sheet}
    </>
  );
}
