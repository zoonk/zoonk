import { type BrandCourse } from "@zoonk/core/brands/directory/contract";
import { type CSSPropertiesWithVariables } from "@zoonk/ui/lib/css-variables";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { type AppRoute, Link } from "../i18n/navigation";

/**
 * Its box is there before the picture is, lit like one on the company's own color, so a card looks
 * finished and nothing moves when the picture comes.
 */
export function CoursePicture({
  className,
  color,
  imageUrl,
  isMain = false,
}: {
  className?: string;
  color: string | null;
  imageUrl: string | null;
  /**
   * The page's first picture. React asks for every other picture as soon as a link to its page is
   * prefetched, unless it's low priority, so one page would load them all.
   */
  isMain?: boolean;
}) {
  const style: CSSPropertiesWithVariables = {
    "--course-color": color ?? "var(--muted-foreground)",
  };

  return (
    <span
      className={cn(
        "relative block shrink-0 overflow-hidden rounded-xl",
        "bg-[color-mix(in_oklab,var(--course-color)_14%,var(--background))] dark:bg-[color-mix(in_oklab,var(--course-color)_38%,var(--background))]",
        "bg-linear-to-br from-white/40 to-black/6 dark:from-white/8 dark:to-black/20",
        className,
      )}
      style={style}
    >
      {imageUrl && (
        // oxlint-disable-next-line next/no-img-element -- It's a picture we already store at its size.
        <img
          alt=""
          className="absolute inset-0 size-full object-cover"
          fetchPriority={isMain ? "high" : "low"}
          src={imageUrl}
        />
      )}
    </span>
  );
}

export const PROFILE_CARD_LINK_CLASS =
  "group focus-visible:ring-ring/50 press ring-offset-background flex rounded-xl ring-offset-4 outline-none [--press-scale:0.99] focus-visible:ring-[3px]";

export const PROFILE_CARD_TITLE_CLASS =
  "text-reading leading-snug font-semibold tracking-tight wrap-anywhere decoration-1 underline-offset-4 group-hover:underline";

/** Courses a page lists together, all the same size: four to a line on a computer, a list on a phone. */
export const COURSE_GRID_CLASS =
  "grid gap-5 sm:grid-cols-2 sm:gap-x-6 sm:gap-y-9 lg:grid-cols-3 xl:grid-cols-4";

/** `home` is where the app keeps the company's pages: `/b/acme`, or nothing on its own site. */
export function getCourseHref({
  course,
  home,
}: {
  course: Pick<BrandCourse, "byZoonk" | "slug">;
  home: string;
}): string {
  return `${home}/${course.byZoonk ? "c" : "courses"}/${course.slug}`;
}

/** A course wherever a company or a product lists it: beside its picture on a phone, under it on a computer. */
export function CourseCard<const Href extends string>({
  color,
  course,
  group,
  href,
  isMain = false,
  step,
}: {
  color: string | null;
  course: Pick<BrandCourse, "imageUrl" | "lessonCount" | "title">;
  /** Its topic or its product, where the list around it doesn't say. */
  group?: string;
  href: AppRoute<Href>;
  isMain?: boolean;
  /** Its place among courses taken in order. */
  step?: number;
}) {
  const t = useExtracted();

  const facts = [
    group,
    course.lessonCount !== null &&
      t("{count, plural, one {# lesson} other {# lessons}}", { count: course.lessonCount }),
  ].filter(Boolean);

  return (
    <Link
      className={cn(
        PROFILE_CARD_LINK_CLASS,
        "items-center gap-4 sm:flex-col sm:items-stretch sm:gap-3",
      )}
      href={href}
    >
      <CoursePicture
        className="h-18 w-26 rounded-lg sm:aspect-3/2 sm:h-auto sm:w-full sm:rounded-xl"
        color={color}
        imageUrl={course.imageUrl}
        isMain={isMain}
      />
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className={cn(PROFILE_CARD_TITLE_CLASS, "text-pretty")}>
          {step !== undefined && (
            <span className="text-muted-foreground me-2 inline-block font-mono text-sm font-normal tabular-nums">
              {step}
            </span>
          )}
          {course.title}
        </span>
        {facts.length > 0 && (
          <span className="text-muted-foreground text-compact">{facts.join(" · ")}</span>
        )}
      </span>
    </Link>
  );
}
