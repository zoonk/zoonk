"use client";

import { type TeamCourse } from "@zoonk/core/brands/academy/get-brand-academy";
import {
  ListRowContent,
  ListRowDescription,
  ListRowLeading,
  ListRowLinkWithAction,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { SortableGrip } from "@zoonk/learn/_components/sortable-list";
import { CoursePicture } from "@zoonk/learner-web/company/course-card";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { Button } from "@zoonk/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@zoonk/ui/components/dropdown-menu";
import { cn } from "@zoonk/ui/lib/utils";
import { ArrowDownIcon, ArrowUpIcon, EllipsisIcon, EyeOffIcon, PencilIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { WaitingDot } from "./waiting-dot";

export type CourseMoves = {
  /** Left out for the last of its list, as `onUp` is for the first. */
  onDown?: () => void;
  onHide: () => void;
  onUp?: () => void;
};

function CourseMenu({
  course: { id, title },
  isAlone,
  moves: { onDown, onHide, onUp },
}: {
  course: TeamCourse;
  isAlone: boolean;
  moves: CourseMoves;
}) {
  const t = useExtracted();
  const router = useRouter();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            aria-label={t("Change “{title}”", { title })}
            className="shrink-0"
            edge="end"
            size="icon"
            variant="ghost"
          >
            <EllipsisIcon aria-hidden="true" />
          </Button>
        }
      />
      <DropdownMenuContent align="end" className="w-44">
        <DropdownMenuItem onClick={() => router.push(`/dashboard/courses/${id}`)}>
          <PencilIcon aria-hidden="true" />
          {t("Edit")}
        </DropdownMenuItem>
        {!isAlone && (
          <>
            <DropdownMenuItem disabled={!onUp} onClick={onUp}>
              <ArrowUpIcon aria-hidden="true" />
              {t("Move up")}
            </DropdownMenuItem>
            <DropdownMenuItem disabled={!onDown} onClick={onDown}>
              <ArrowDownIcon aria-hidden="true" />
              {t("Move down")}
            </DropdownMenuItem>
          </>
        )}
        <DropdownMenuItem onClick={onHide}>
          <EyeOffIcon aria-hidden="true" />
          {t({ description: "Takes a course off a company's page.", message: "Hide" })}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** The page's first course is its one large thing, so its picture is over its words on a phone. */
const LEAD_ACTIONS_CLASS =
  "max-sm:pointer-events-none max-sm:absolute max-sm:inset-x-0 max-sm:top-0 max-sm:flex max-sm:flex-col";

/**
 * A course as the page draws it, which opens it: pictured, or numbered in a how-to list. Its place
 * changes by its grip or its menu.
 */
export function PageCourseRow({
  color,
  course,
  isAlone,
  isLead = false,
  isWaiting,
  language,
  moves,
  number,
}: {
  color: string | null;
  course: TeamCourse;
  /** The only one of its list, so it has nowhere to move. */
  isAlone: boolean;
  isLead?: boolean;
  isWaiting: boolean;
  language: string;
  moves: CourseMoves;
  /** Its place in a how-to list, from 1. */
  number?: number;
}) {
  const t = useExtracted();
  const { id, imageUrl, line, title } = course;

  const actions = (
    <div className="flex items-center">
      {!isAlone && <SortableGrip label={t("Move “{title}”", { title })} />}
      <CourseMenu course={course} isAlone={isAlone} moves={moves} />
    </div>
  );

  return (
    <div className="relative">
      <ListRowLinkWithAction
        action={
          // One structure for both, so the grip that made a course the lead keeps its focus.
          <div className={cn(isLead && LEAD_ACTIONS_CLASS)}>
            <div className={isLead ? "aspect-3/2 sm:hidden" : "hidden"} />
            <div className={cn(isLead && "pointer-events-auto self-end pt-1.5")}>{actions}</div>
          </div>
        }
        className={cn(isLead && "pb-3 max-sm:flex-col max-sm:gap-1.5 sm:items-center sm:gap-5")}
        href={`/dashboard/courses/${id}`}
      >
        {number === undefined ? (
          <CoursePicture
            className={
              isLead
                ? "aspect-3/2 w-full sm:w-64"
                : "my-2 size-14 self-center rounded-lg pointer-fine:my-2.5"
            }
            color={color}
            imageUrl={imageUrl}
            isMain={isLead}
          />
        ) : (
          <ListRowLeading className="text-muted-foreground w-4 justify-end font-mono text-xs tabular-nums">
            {number}
          </ListRowLeading>
        )}
        <ListRowContent className={cn(isLead ? "gap-1 max-sm:pe-20" : "gap-0.5")}>
          <ListRowTitle
            className={cn(isLead && "text-lg leading-snug font-semibold tracking-tight")}
            data-slot={isLead ? "lead-course-title" : "list-row-title"}
            lang={language}
          >
            {title}
            {isWaiting && <WaitingDot />}
          </ListRowTitle>
          <ListRowDescription
            className={cn(isLead && "text-sm")}
            data-slot={isLead ? "lead-course-line" : "list-row-description"}
            lang={language}
          >
            {line}
          </ListRowDescription>
        </ListRowContent>
      </ListRowLinkWithAction>
    </div>
  );
}
