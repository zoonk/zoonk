"use client";

import { isCourse, listCourseLessons } from "@zoonk/core/brands/lessons/company-course";
import { type PlacedCourse } from "@zoonk/core/brands/lessons/page-order";
import {
  ListRowContent,
  ListRowLinkWithAction,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { SortableGrip } from "@zoonk/learn/_components/sortable-list";
import {
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
} from "@zoonk/ui/components/dropdown-menu";
import { EyeOffIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { ChangeMenu, MoveItems, type Moves } from "../courses/change-menu";
import { LessonCover } from "../lessons/lesson-cover";

const NO_TOPIC = "none";

export type LessonMoves = Moves & { onHide: () => void; onTopic: (topicId: string | null) => void };

function LessonMenu({
  course: { title, topicId },
  moves: { onDown, onHide, onTopic, onUp },
  topics,
}: {
  course: PlacedCourse;
  moves: LessonMoves;
  topics: readonly { id: string; name: string }[];
}) {
  const t = useExtracted();

  return (
    <ChangeMenu label={t("Change “{title}”", { title })}>
      <MoveItems onDown={onDown} onUp={onUp} />
      <DropdownMenuItem onClick={onHide}>
        <EyeOffIcon aria-hidden="true" />
        {t({ description: "Takes a course off a company's page.", message: "Hide" })}
      </DropdownMenuItem>
      {topics.length > 0 && (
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
              onValueChange={(picked: string) => onTopic(picked === NO_TOPIC ? null : picked)}
              value={topicId ?? NO_TOPIC}
            >
              {topics.map(({ id, name }) => (
                <DropdownMenuRadioItem closeOnClick key={id} value={id}>
                  {name}
                </DropdownMenuRadioItem>
              ))}
              <DropdownMenuRadioItem closeOnClick value={NO_TOPIC}>
                {t({
                  description: "Over a company's courses that aren't on any of its page's topics.",
                  message: "No topic",
                })}
              </DropdownMenuRadioItem>
            </DropdownMenuRadioGroup>
          </DropdownMenuGroup>
        </>
      )}
    </ChangeMenu>
  );
}

function toHref(course: PlacedCourse): string {
  const [only, another] = listCourseLessons(course);
  return only && !another ? `/dashboard/lessons/${only.id}` : `/dashboard/courses/${course.id}`;
}

export function LessonOrderRow({
  course,
  moves,
  topics,
}: {
  course: PlacedCourse;
  moves: LessonMoves;
  topics: readonly { id: string; name: string }[];
}) {
  const t = useExtracted();
  const { cover, language, title, topicId } = course;
  const topic = topics.find(({ id }) => id === topicId);

  return (
    <div className="flex items-center gap-1.5">
      <SortableGrip label={t("Move “{title}”", { title })} />
      <div className="min-w-0 flex-1">
        <ListRowLinkWithAction
          action={<LessonMenu course={course} moves={moves} topics={topics} />}
          href={toHref(course)}
        >
          <LessonCover cover={cover} />
          <ListRowContent>
            <ListRowTitle lang={language}>{title}</ListRowTitle>
          </ListRowContent>
          {topic && (
            <ListRowTrailing className="max-w-1/3 truncate font-sans">{topic.name}</ListRowTrailing>
          )}
          {isCourse(course) && (
            <ListRowTrailing>
              {t("{count, plural, one {# lesson} other {# lessons}}", {
                count: listCourseLessons(course).length,
              })}
            </ListRowTrailing>
          )}
        </ListRowLinkWithAction>
      </div>
    </div>
  );
}
