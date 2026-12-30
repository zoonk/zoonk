import { type BrandCourse } from "@zoonk/core/brands/directory/contract";
import { type CSSPropertiesWithVariables } from "@zoonk/ui/lib/css-variables";
import { cn } from "@zoonk/ui/lib/utils";
import {
  COURSE_CARD_CLASS,
  COURSE_PICTURE_CLASS,
} from "@zoonk/ui/patterns/company-page/company-page";
import { useExtracted } from "next-intl";
import { Link } from "../i18n/navigation";
import { getZoonkCourseHref } from "./lesson-href";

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

/** One of Zoonk's own courses about a product: beside its picture on a phone, under it on a computer. */
export function CourseCard({
  color,
  course: { imageUrl, lessonCount, slug, title },
  group,
  home,
}: {
  color: string | null;
  course: Pick<BrandCourse, "imageUrl" | "lessonCount" | "slug" | "title">;
  /** Its topic, where the list around it doesn't say. */
  group?: string;
  /** Where the app keeps the company's pages, such as `/b/acme`. */
  home: string;
}) {
  const t = useExtracted();

  const facts = [
    group,
    lessonCount !== null &&
      t("{count, plural, one {# lesson} other {# lessons}}", { count: lessonCount }),
  ].filter(Boolean);

  return (
    <Link
      className={cn(PROFILE_CARD_LINK_CLASS, COURSE_CARD_CLASS)}
      href={getZoonkCourseHref({ home, slug })}
    >
      <CoursePicture className={COURSE_PICTURE_CLASS} color={color} imageUrl={imageUrl} />
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className={cn(PROFILE_CARD_TITLE_CLASS, "text-pretty")}>{title}</span>
        {facts.length > 0 && (
          <span className="text-muted-foreground text-compact">{facts.join(" · ")}</span>
        )}
      </span>
    </Link>
  );
}
