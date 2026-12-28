"use client";

import { type TeamCourse } from "@zoonk/core/brands/academy/get-brand-academy";
import {
  ListRowContent,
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
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@zoonk/ui/components/dropdown-menu";
import { ArrowDownIcon, ArrowUpIcon, EllipsisIcon, EyeOffIcon, PencilIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { WaitingDot } from "./waiting-dot";

export type CourseMoves = {
  /** Left out for the last of its list, as `onUp` is for the first. */
  onDown?: () => void;
  onHide: () => void;
  onUp?: () => void;
  /** Left out where a course isn't on a topic, as how to use a product isn't. */
  topics?: {
    all: readonly { id: string; name: string }[];
    current: string;
    onPick: (id: string) => void;
  };
};

function CourseMenu({
  course: { id, title },
  isAlone,
  moves: { onDown, onHide, onUp, topics },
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
      <DropdownMenuContent align="end" className="w-52">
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
        {topics && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              <DropdownMenuLabel>
                {t({
                  description: "Over the topics a course on a company's page can be on.",
                  id: "courseTopic",
                  message: "Topic",
                })}
              </DropdownMenuLabel>
              <DropdownMenuRadioGroup
                onValueChange={(picked: string) => topics.onPick(picked)}
                value={topics.current}
              >
                {topics.all.map((topic) => (
                  <DropdownMenuRadioItem closeOnClick key={topic.id} value={topic.id}>
                    {topic.name}
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuGroup>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** A course of the page, which opens it. Its place changes by its grip or its menu. */
export function PageCourseRow({
  color,
  course,
  isAlone,
  isWaiting,
  language,
  moves,
  number,
}: {
  color: string | null;
  course: TeamCourse;
  /** The only one of its list, so it has nowhere to move there. */
  isAlone: boolean;
  isWaiting: boolean;
  language: string;
  moves: CourseMoves;
  /** Its place in how to use a product, from 1. */
  number?: number;
}) {
  const t = useExtracted();
  const { id, imageUrl, title } = course;

  return (
    <div className="flex items-center gap-1.5">
      <SortableGrip label={t("Move “{title}”", { title })} />
      <div className="min-w-0 flex-1">
        <ListRowLinkWithAction
          action={<CourseMenu course={course} isAlone={isAlone} moves={moves} />}
          href={`/dashboard/courses/${id}`}
        >
          {number !== undefined && (
            <ListRowLeading className="text-muted-foreground justify-end font-mono text-xs tabular-nums">
              {number}
            </ListRowLeading>
          )}
          <CoursePicture
            className="my-1.5 aspect-3/2 h-11 self-center rounded-lg"
            color={color}
            imageUrl={imageUrl}
          />
          <ListRowContent>
            <ListRowTitle lang={language}>
              {title}
              {isWaiting && <WaitingDot />}
            </ListRowTitle>
          </ListRowContent>
        </ListRowLinkWithAction>
      </div>
    </div>
  );
}
