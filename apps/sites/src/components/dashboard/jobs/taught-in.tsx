"use client";

import { Button } from "@zoonk/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@zoonk/ui/components/dropdown-menu";
import { PlusIcon, XIcon } from "lucide-react";
import { useExtracted } from "next-intl";

type Course = { id: string; title: string };

/** Which of the company's courses teach a requirement. A course joins once it has lessons. */
export function TaughtIn({
  courseIds,
  courses,
  onChange,
}: {
  courseIds: readonly string[];
  courses: readonly Course[];
  onChange: (courseIds: string[]) => void;
}) {
  const t = useExtracted();
  const taught = courses.filter(({ id }) => courseIds.includes(id));
  const others = courses.filter(({ id }) => !courseIds.includes(id));

  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <span className="text-muted-foreground pr-1">
        {t({
          description: "Before the names of the courses that teach what a job asks for.",
          message: "Taught in",
        })}
      </span>
      {taught.map(({ id, title }) => (
        <Button
          aria-label={t({
            description: "[button] For screen readers: takes something off a list.",
            message: "Remove “{title}”",
            values: { title },
          })}
          className="max-w-full"
          key={id}
          onClick={() => onChange(courseIds.filter((courseId) => courseId !== id))}
          size="sm"
          variant="outline"
        >
          <span className="truncate">{title}</span>
          <XIcon aria-hidden="true" className="text-muted-foreground" />
        </Button>
      ))}
      {others.length > 0 && (
        <DropdownMenu>
          <DropdownMenuTrigger
            render={<Button icon={<PlusIcon aria-hidden="true" />} size="sm" variant="ghost" />}
          >
            {t({
              description: "[lesson-course] A company's course of lessons.",
              id: "lessonCourse",
              message: "Course",
            })}
          </DropdownMenuTrigger>
          <DropdownMenuContent className="w-72">
            {others.map(({ id, title }) => (
              <DropdownMenuItem key={id} onClick={() => onChange([...courseIds, id])}>
                {title}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </div>
  );
}
