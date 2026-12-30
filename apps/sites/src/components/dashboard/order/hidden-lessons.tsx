"use client";

import { type PlacedCourse } from "@zoonk/core/brands/lessons/page-order";
import { LIST_ROW_CLASS, ListRowContent, ListRowTitle } from "@zoonk/learn/_components/list-group";
import { cn } from "@zoonk/ui/lib/utils";
import { EyeOffIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { FoldedRows } from "../folded-rows";
import { LessonCover } from "../lessons/lesson-cover";
import { ShowCourseButton } from "../show-on-page";

/** What the company took off its page, each one press from where it was. */
export function HiddenLessons({
  lessons,
  onShow,
}: {
  lessons: readonly PlacedCourse[];
  onShow: (placeId: string) => void;
}) {
  const t = useExtracted();

  const title = t({
    description: "Title of the folded list of courses a company took off its page.",
    message: "Hidden",
  });

  return (
    <FoldedRows count={lessons.length} icon={<EyeOffIcon aria-hidden="true" />} title={title}>
      {lessons.map(({ cover, id, language, placeId, title: name }) => (
        <li className={cn(LIST_ROW_CLASS, "items-center")} key={id}>
          <LessonCover className="opacity-60" cover={cover} />
          <ListRowContent>
            <ListRowTitle className="text-muted-foreground" lang={language}>
              {name}
            </ListRowTitle>
          </ListRowContent>
          <ShowCourseButton onClick={() => onShow(placeId)} title={name} />
        </li>
      ))}
    </FoldedRows>
  );
}
