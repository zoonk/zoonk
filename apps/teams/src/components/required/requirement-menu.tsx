"use client";

import { useTakeOff } from "@/components/courses/take-off";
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
}: {
  company: string;
  course: Parameters<typeof useTakeOff>[0]["course"];
}) {
  const t = useExtracted();
  const takeOff = useTakeOff({ back: getRequiredPath(company), company, course });

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              aria-label={t("More")}
              edge="end"
              icon={<EllipsisIcon aria-hidden="true" />}
              size="icon-bar"
              variant="ghost"
            />
          }
        />
        <DropdownMenuContent align="end">
          <DropdownMenuItem onClick={takeOff.press}>{takeOff.label}</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {takeOff.sheet}
    </>
  );
}
