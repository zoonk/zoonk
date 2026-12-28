"use client";

import { type EditableBrandPage } from "@zoonk/core/brands/pages/get-brand-page";
import { WantLabel } from "@zoonk/learn/company/want-label";
import { CoursePicture } from "@zoonk/learner-web/company/course-card";
import { SOCIAL_ICONS } from "@zoonk/ui/components/brand-icons";
import { buttonVariants } from "@zoonk/ui/components/button";
import { CompanyMark } from "@zoonk/ui/components/company-mark";
import { cn } from "@zoonk/ui/lib/utils";
import { getSocialNetwork } from "@zoonk/utils/social-networks";
import { PaperclipIcon } from "lucide-react";
import { useExtracted } from "next-intl";

const COURSES_SHOWN = 3;

function PreviewCourses({
  color,
  courses,
  title,
}: Pick<EditableBrandPage, "courses"> & { color: string | null; title: string | null }) {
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
  color,
  courses,
  example,
  line,
  links,
  logo,
  name,
  title,
  topics,
}: Pick<EditableBrandPage, "courses" | "topics"> & {
  color: string | null;
  example: string;
  line: string | null;
  links: readonly string[];
  logo: string | null;
  /** The company's, which its mark is made from. */
  name: string;
  title: string;
}) {
  const t = useExtracted();

  const groups = [...topics, { id: null, name: null }]
    .map(({ id, name: topic }) => ({
      courses: courses.filter(({ kind, topicId }) => kind === "idea" && topicId === id),
      id,
      topic,
    }))
    .filter((group) => group.courses.length > 0);

  return (
    <div
      aria-hidden="true"
      className="bg-background flex flex-col items-center gap-7 rounded-xl px-5 py-8 shadow-sm select-none sm:px-8 sm:py-10"
    >
      <span className="flex max-w-md flex-col items-center gap-2 text-center">
        <CompanyMark className="mb-1 size-10" color={color} logo={logo} name={name} />
        <span className="text-2xl font-semibold tracking-[-0.03em] text-balance wrap-anywhere sm:text-3xl">
          {title}
        </span>
        {line && <span className="text-muted-foreground text-balance wrap-anywhere">{line}</span>}
        {links.length > 0 && (
          <span className="text-muted-foreground flex flex-wrap justify-center gap-4 pt-1">
            {links.map((link) => {
              const network = getSocialNetwork(link);
              const Icon = network && SOCIAL_ICONS[network.name];
              return Icon && <Icon className="size-4" key={link} />;
            })}
          </span>
        )}
      </span>
      {groups.map(({ courses: listed, id, topic }) => (
        <PreviewCourses color={color} courses={listed} key={id} title={topic} />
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
