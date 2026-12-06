"use client";

import { cn } from "@zoonk/ui/lib/utils";
import { BriefcaseIcon, UsersIcon } from "lucide-react";
import { useExtracted } from "next-intl";

export type LessonAudience = "general" | "practitioner";

/** Whom lessons are written for, in one name everywhere: a course in the catalog, a plan, a switch. */
export function useAudienceNames(): Record<LessonAudience, string> {
  const t = useExtracted();

  return {
    general: t({
      description:
        "Marks lessons or a course written for anyone, which explain the field's terms, beside lessons for people who work in that field.",
      message: "For everyone",
    }),
    practitioner: t({
      description:
        "Marks lessons or a course written for people who work in its field, such as doctors, beside another course with the same title for everyone.",
      message: "For professionals",
    }),
  };
}

/** The name alone, for a line that draws its own mark. */
export function AudienceName({ audience }: { audience: LessonAudience }) {
  return useAudienceNames()[audience];
}

export function AudienceMark({
  audience,
  className,
}: {
  audience: LessonAudience;
  className?: string;
}) {
  const names = useAudienceNames();
  const Icon = audience === "practitioner" ? BriefcaseIcon : UsersIcon;

  return (
    <span className={cn("inline-flex items-center gap-1 align-middle font-sans", className)}>
      <Icon aria-hidden="true" className="size-3.5 shrink-0" />
      {names[audience]}
    </span>
  );
}
