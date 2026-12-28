"use client";

import { LearnLink } from "@zoonk/learn/learn-link";
import { HorizontalScroll, HorizontalScrollContent } from "@zoonk/ui/components/horizontal-scroll";
import { TOGGLE_LINK_CLASS } from "@zoonk/ui/components/toggle";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { type CourseTopic } from "./find-courses";

function reveal(item: HTMLLIElement | null) {
  item?.scrollIntoView({ block: "nearest", inline: "nearest" });
}

/** A company's topics on one row, each its own page, so one can be shared and the way back works. */
export function CourseTopics({
  className,
  current,
  home,
  onPick,
  topics,
}: {
  className?: string;
  /** The open topic's id, or null for all the courses. */
  current: string | null;
  home: string;
  onPick: () => void;
  topics: readonly CourseTopic[];
}) {
  const t = useExtracted();

  const all = {
    href: home || "/",
    id: null,
    name: t({
      description:
        "[catalog-filter] The first in a row of topics over a company's courses: shows every course.",
      message: "All",
    }),
  };

  return (
    <nav
      aria-label={t({
        description: "Names the row of topics a company's courses can be narrowed to.",
        message: "Topics",
      })}
      className={cn("-mb-2 min-w-0", className)}
    >
      <HorizontalScroll
        className="[&>button]:bottom-2"
        labels={{ left: t("Scroll left"), right: t("Scroll right") }}
      >
        <HorizontalScrollContent as="ul" className="lg:gap-1.5">
          {[
            all,
            ...topics.map((topic) => ({ ...topic, href: `${home}/topics/${topic.slug}` })),
          ].map(({ href, id, name }) => (
            <li key={href} ref={id === current ? reveal : undefined}>
              <LearnLink
                aria-current={id === current ? "page" : undefined}
                className={TOGGLE_LINK_CLASS}
                href={href}
                onClick={onPick}
                scroll={false}
              >
                {name}
              </LearnLink>
            </li>
          ))}
        </HorizontalScrollContent>
      </HorizontalScroll>
    </nav>
  );
}
