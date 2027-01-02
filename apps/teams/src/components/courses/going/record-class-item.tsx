"use client";

import { getTaughtPath } from "@/lib/training-paths";
import { LearnLink } from "@zoonk/learn/learn-link";
import { DropdownMenuItem } from "@zoonk/ui/components/dropdown-menu";
import { PresentationIcon } from "lucide-react";
import { useExtracted } from "next-intl";

/** In a course's menu: somebody taught it in a room. */
export function RecordClassItem({ company, trainingId }: { company: string; trainingId: string }) {
  const t = useExtracted();

  return (
    <DropdownMenuItem render={<LearnLink href={getTaughtPath({ company, trainingId })} />}>
      <PresentationIcon aria-hidden="true" />
      {t({
        description:
          "Opens the page where somebody records a training a person taught in a room: the day, the place and who was there.",
        message: "Record a class",
      })}
    </DropdownMenuItem>
  );
}
