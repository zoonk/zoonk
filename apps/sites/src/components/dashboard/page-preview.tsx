"use client";

import { type EditableBrandPage } from "@zoonk/core/brands/pages/get-brand-page";
import { CoursePicture } from "@zoonk/learner-web/company/course-card";
import { COURSES_WITH_TOPICS } from "@zoonk/learner-web/company/find-courses";
import { CompanyMark } from "@zoonk/ui/components/company-mark";
import { SOCIAL_ICONS } from "@zoonk/ui/components/social-icons";
import { cn } from "@zoonk/ui/lib/utils";
import { getSocialNetwork } from "@zoonk/utils/social-networks";
import { PaperclipIcon, SearchIcon } from "lucide-react";
import { useExtracted } from "next-intl";

const COURSES_SHOWN = 6;

/** What narrows the courses: one field, then the page's topics. */
function PreviewFinder({ courses, topics }: Pick<EditableBrandPage, "courses" | "topics">) {
  const t = useExtracted();

  const chips = [
    {
      id: "all",
      name: t({
        description:
          "[catalog-filter] The first in a row of topics over a company's courses: shows every course.",
        message: "All",
      }),
    },
    ...(courses.some(({ kind }) => kind === "howTo")
      ? [
          {
            id: "start",
            name: t({
              description:
                "The first topic of a company's courses, which teach how to use its products, in order.",
              message: "Start here",
            }),
          },
        ]
      : []),
    ...topics,
  ];

  return (
    <span className="flex flex-col gap-3">
      <span className="border-input text-muted-foreground flex h-9 items-center gap-2 rounded-lg border px-3 text-sm">
        <SearchIcon className="size-4 shrink-0" />
        <span className="min-w-0 flex-1 truncate">
          {t({
            description:
              "In the empty field over a company's courses. What someone types there finds a course as they type, or is sent to have a plan made.",
            message: "What do you want to do?",
          })}
        </span>
        <PaperclipIcon className="size-4 shrink-0" />
      </span>
      {courses.length >= COURSES_WITH_TOPICS && (
        <span className="flex h-6.5 flex-wrap gap-1.5 overflow-hidden">
          {chips.map(({ id, name }, index) => (
            <span
              className={cn(
                "text-muted-foreground max-w-full truncate rounded-md border px-2 py-1 text-xs",
                index === 0 && "bg-muted text-foreground border-transparent",
              )}
              key={id}
            >
              {name}
            </span>
          ))}
        </span>
      )}
    </span>
  );
}

function PreviewLinks({ links }: { links: readonly string[] }) {
  const pages = links.flatMap((link) => getSocialNetwork(link) ?? []);

  return (
    pages.length > 0 && (
      <span className="text-muted-foreground flex shrink-0 gap-3 pt-1">
        {pages.map(({ name }) => {
          const Icon = SOCIAL_ICONS[name];
          return <Icon className="size-4" key={name} />;
        })}
      </span>
    )
  );
}

/** The company's page in small, as a visitor first sees it. It's a picture: nothing in it can be pressed. */
export function PagePreview({
  color,
  courses,
  line,
  links,
  logo,
  name,
  title,
  topics,
}: Pick<EditableBrandPage, "courses" | "topics"> & {
  color: string | null;
  line: string | null;
  links: readonly string[];
  logo: string | null;
  /** The company's, which its mark is made from. */
  name: string;
  title: string;
}) {
  return (
    <div
      aria-hidden="true"
      className="bg-background flex flex-col gap-6 rounded-xl p-5 shadow-sm select-none sm:p-8"
    >
      <span className="flex items-center gap-2">
        <CompanyMark className="size-7" color={color} logo={logo} name={name} />
        <span className="min-w-0 truncate text-sm font-medium">{title}</span>
      </span>
      <span className="flex items-start justify-between gap-6">
        <span className="min-w-0 text-xl font-semibold tracking-tight text-balance wrap-anywhere">
          {line?.trim() ? line : title}
        </span>
        <PreviewLinks links={links} />
      </span>
      <PreviewFinder courses={courses} topics={topics} />
      <span className="grid grid-cols-3 gap-x-4 gap-y-6">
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
    </div>
  );
}
