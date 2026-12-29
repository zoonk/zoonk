"use client";

import { type LessonIcon } from "@zoonk/core/library/icons/lesson-icon-contract";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { LessonPicture } from "./lesson-picture";
import { ListRowContent, ListRowLink, ListRowTitle } from "./list-group";
import { DoneMark } from "./status-mark";

export function StageLessons({ className, ...props }: React.ComponentProps<"ul">) {
  return <ul className={cn("flex flex-col", className)} data-slot="stage-lessons" {...props} />;
}

const PICTURE_SIZE = 32;

/** One lesson of a stage: waiting as a line drawing, learned in color with a check. */
export function StageLesson({
  done = false,
  href,
  picture,
  title,
}: {
  done?: boolean;
  href: string;
  picture: LessonIcon | null;
  title: string;
}) {
  const t = useExtracted();

  return (
    <li>
      <ListRowLink
        className="min-h-12 items-center"
        end={
          done && (
            <>
              <DoneMark />
              <span className="sr-only">{t("Done")}</span>
            </>
          )
        }
        href={href}
      >
        <LessonPicture className="size-8" drawn={!done} picture={picture} size={PICTURE_SIZE} />
        <ListRowContent>
          <ListRowTitle className={cn(done && "text-muted-foreground font-normal")}>
            {title}
          </ListRowTitle>
        </ListRowContent>
      </ListRowLink>
    </li>
  );
}
