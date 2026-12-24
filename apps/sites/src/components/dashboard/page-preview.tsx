"use client";

import { CoursePicture } from "@zoonk/learner-web/company/course-card";
import { type Academy } from "@zoonk/core/brands/academy/get-academy";
import { WantLabel } from "@zoonk/learn/company/want-label";
import { buttonVariants } from "@zoonk/ui/components/button";
import { CompanyMark } from "@zoonk/ui/components/company-mark";
import { cn } from "@zoonk/ui/lib/utils";
import { PaperclipIcon } from "lucide-react";
import { useExtracted } from "next-intl";

const COURSES_SHOWN = 3;

/** One group in small, its first course first. */
function PreviewShelf({
  color,
  shelf: { courses, title },
}: {
  color: string | null;
  shelf: Pick<Academy["shelves"][number], "courses" | "title">;
}) {
  return (
    <span className="flex w-full flex-col gap-3">
      {title && <span className="text-sm font-semibold wrap-anywhere">{title}</span>}
      <span className="grid grid-cols-3 gap-3">
        {courses.slice(0, COURSES_SHOWN).map((course) => (
          <span className="flex min-w-0 flex-col gap-1.5" key={course.id}>
            <CoursePicture
              className="aspect-3/2 w-full rounded-lg"
              color={color}
              imageUrl={course.imageUrl}
            />
            <span className="line-clamp-2 text-xs font-medium">{course.title}</span>
          </span>
        ))}
      </span>
    </span>
  );
}

/** The company's page in small, as a visitor first sees it. It's a picture: nothing in it can be pressed. */
export function PagePreview({
  className,
  color,
  example,
  line,
  logo,
  name,
  shelves,
  title,
}: {
  className?: string;
  color: string | null;
  example: string;
  line: string | null;
  logo: string | null;
  /** The company's, which its mark is made from. */
  name: string;
  shelves: Academy["shelves"];
  /** What the page is called. */
  title: string;
}) {
  const t = useExtracted();
  const pictured = shelves.filter(({ courses }) => courses.length > 0);

  return (
    <div
      aria-hidden="true"
      className={cn(
        "bg-background flex flex-col items-center gap-7 rounded-xl px-5 py-8 shadow-sm select-none sm:px-8 sm:py-10",
        className,
      )}
    >
      <span className="flex max-w-md flex-col items-center gap-2 text-center">
        <CompanyMark className="mb-1 size-10" color={color} logo={logo} name={name} />
        <span className="text-2xl font-semibold tracking-[-0.03em] text-balance wrap-anywhere sm:text-3xl">
          {title}
        </span>
        {line && <span className="text-muted-foreground text-balance wrap-anywhere">{line}</span>}
      </span>
      {pictured.map((shelf) => (
        <PreviewShelf
          color={color}
          key={shelf.id}
          shelf={{ ...shelf, title: pictured.length > 1 ? shelf.title : null }}
        />
      ))}
      <span className="border-input flex w-full max-w-md flex-col gap-8 rounded-2xl border p-4 text-base shadow-sm">
        <span className="line-clamp-2">
          <WantLabel /> <span className="text-muted-foreground wrap-anywhere">{example}</span>
        </span>
        <span className="flex items-center justify-between gap-3">
          <span className="text-muted-foreground flex min-w-0 items-center gap-1.5 text-sm">
            <PaperclipIcon className="size-4 shrink-0" />
            <span className="truncate max-sm:hidden">{t("Add a file or link")}</span>
          </span>
          <span className={cn(buttonVariants(), "shrink-0")}>{t("Build my plan")}</span>
        </span>
      </span>
    </div>
  );
}
