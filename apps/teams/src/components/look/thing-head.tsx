import { type DueValues } from "@/components/given/day";
import { CourseArt } from "@zoonk/learn/_components/course-cover";
import { PageTitle } from "@zoonk/learn/_components/page";
import { ChevronRightIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type Opens, OpensBox } from "./opens";

/**
 * The head of a course's or a training's page, as `PlaceChildPage`'s `header`: its cover beside its
 * name, and across the screen over it on a phone.
 */
export function ThingHead({
  children,
  title,
  ...art
}: Pick<
  React.ComponentProps<typeof CourseArt>,
  "art" | "ground" | "isDraft" | "photo" | "picture"
> & {
  /** One thing under its name: `HeadCount`, or `HeadLine`. */
  children?: React.ReactNode;
  title: string;
}) {
  return (
    <header className="@container/head" data-slot="thing-head">
      <div className="flex flex-col gap-5 @2xl/head:flex-row @2xl/head:items-center @2xl/head:gap-7">
        <CourseArt
          className="-mx-(--page-gutter,0px) aspect-auto h-36 rounded-none @2xl/head:mx-0 @2xl/head:aspect-square @2xl/head:h-40 @2xl/head:shrink-0 @2xl/head:rounded-xl"
          {...art}
        />
        <div className="flex min-w-0 flex-col gap-3">
          <PageTitle className="long-words wrap-anywhere">{title}</PageTitle>
          {children}
        </div>
      </div>
    </header>
  );
}

/** One line under the name that isn't a count, such as the document a draft came from. */
export function HeadLine({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-muted-foreground flex min-w-0 items-start gap-2 text-base [&_svg]:mt-1 [&_svg]:size-4 [&_svg]:shrink-0">
      {children}
    </p>
  );
}

const big = (words: React.ReactNode) => (
  <span className="text-foreground me-1 text-4xl leading-none font-semibold tracking-tight tabular-nums">
    {words}
  </span>
);

/** How many people have done it. Pressed, it lists everybody it counts. */
export function HeadCount({
  by,
  done,
  open,
  total,
}: {
  /** The day it's for, where that's everybody's. */
  by?: DueValues;
  done: number;
  open?: Opens;
  total: number;
}) {
  const t = useExtracted();

  const words = by
    ? t.rich({
        description:
          "Under a course's name: how many of its people have finished it, and the day it's for. The first number is large. {day} is a weekday such as “Friday” or a date such as “January 15”. “By today” is when it's due, never “so far”.",
        message:
          "<big>{done, number}</big> of {total, plural, one {# person} other {# people}}, {isToday, select, yes {by today} other {by {day}}}",
        values: { ...by, big, done, total },
      })
    : t.rich({
        description:
          "Under a course's name: how many of its people have finished it. The first number is large.",
        message: "<big>{done, number}</big> of {total, plural, one {# person} other {# people}}",
        values: { big, done, total },
      });

  return (
    <p className="flex">
      <OpensBox
        className="text-muted-foreground [button&,a&]:hover:text-foreground rounded-sm text-start text-base leading-none"
        open={open}
      >
        {words}
        {open && (
          <ChevronRightIcon aria-hidden="true" className="ms-1 inline size-4 align-text-bottom" />
        )}
      </OpensBox>
    </p>
  );
}
