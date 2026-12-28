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
import {
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
} from "@zoonk/ui/components/dropdown-menu";
import { EyeOffIcon, PencilIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { ChangeMenu, MoveItems, type Moves } from "./change-menu";
import { WaitingDot } from "./waiting-dot";

export type CourseMoves = Moves & {
  onHide: () => void;
  /** Left out where a course isn't on a topic, as how to use a product isn't. */
  topics?: {
    all: readonly { id: string; name: string }[];
    current: string;
    onPick: (id: string) => void;
  };
};

function CourseMenu({
  course: { id, title },
  moves: { onDown, onHide, onUp, topics },
}: {
  course: TeamCourse;
  moves: CourseMoves;
}) {
  const t = useExtracted();
  const router = useRouter();

  return (
    <ChangeMenu label={t("Change “{title}”", { title })}>
      <DropdownMenuItem onClick={() => router.push(`/dashboard/courses/${id}`)}>
        <PencilIcon aria-hidden="true" />
        {t("Edit")}
      </DropdownMenuItem>
      <MoveItems onDown={onDown} onUp={onUp} />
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
    </ChangeMenu>
  );
}

/** A course of the page, which opens it. Its place changes by its grip or its menu. */
export function PageCourseRow({
  color,
  course,
  isWaiting,
  language,
  moves,
  number,
}: {
  color: string | null;
  course: TeamCourse;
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
          action={<CourseMenu course={course} moves={moves} />}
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
