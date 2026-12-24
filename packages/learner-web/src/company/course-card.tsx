import { type BrandCourse } from "@zoonk/core/brands/directory/contract";
import { type CSSPropertiesWithVariables } from "@zoonk/ui/lib/css-variables";
import { cn } from "@zoonk/ui/lib/utils";
import { type AppRoute, Link } from "../i18n/navigation";

type CardCourse = Pick<BrandCourse, "imageUrl" | "line" | "title">;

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
   * The page's one large picture, which comes first. React asks for every other picture as soon as
   * a link to its page is prefetched, unless it's low priority, so one course would load them all.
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

const LINK_CLASS =
  "group focus-visible:ring-ring/50 press ring-offset-background flex rounded-xl ring-offset-4 outline-none [--press-scale:0.99] focus-visible:ring-[3px]";

export const COURSE_TITLE_CLASS =
  "leading-snug font-semibold tracking-tight wrap-anywhere decoration-1 underline-offset-4 group-hover:underline";

/** A course's address, below where the app keeps a company's courses. */
export function toCourseHref({
  course,
  coursesPath,
}: {
  course: Pick<BrandCourse, "slug">;
  coursesPath: string;
}): string {
  return `${coursesPath}/${course.slug}`;
}

const CARD_CLASS = {
  lead: "h-full flex-col gap-4 lg:flex-col-reverse lg:gap-5",
  row: "items-center gap-4 lg:gap-6",
  small: "items-center gap-4 lg:flex-col lg:items-stretch lg:gap-3",
};

const PICTURE_CLASS = {
  lead: "aspect-3/2 w-full lg:grow",
  row: "size-24 lg:aspect-3/2 lg:h-auto lg:w-56",
  small: "size-24 lg:aspect-3/2 lg:h-auto lg:w-full",
};

/**
 * A course on a company's page, wherever it's drawn. `lead` is a group's one large thing,
 * its words over its picture on a computer, where they'd fall below the first screen. The small
 * one has its picture beside the words on a phone and over them on a computer, and `row` keeps it
 * beside them on both, for a group too short to fill a line of cards.
 */
export function CourseCard<const Href extends string>({
  color,
  course,
  eyebrow,
  href,
  size = "small",
}: {
  color: string | null;
  course: CardCourse;
  /** What the course is about, where its group doesn't say. */
  eyebrow?: string;
  href: AppRoute<Href>;
  size?: keyof typeof CARD_CLASS;
}) {
  const lead = size === "lead";

  return (
    <Link className={cn(LINK_CLASS, CARD_CLASS[size])} href={href}>
      <CoursePicture
        className={PICTURE_CLASS[size]}
        color={color}
        imageUrl={course.imageUrl}
        isMain={lead}
      />
      <span className={cn("flex min-w-0 flex-col", lead ? "gap-1.5" : "gap-1")}>
        {eyebrow && <span className="text-muted-foreground text-sm font-medium">{eyebrow}</span>}
        <span
          className={cn(
            COURSE_TITLE_CLASS,
            lead ? "text-2xl text-balance lg:text-3xl" : "text-base lg:text-lg",
          )}
        >
          {course.title}
        </span>
        <span className={cn("text-muted-foreground text-sm", lead && "text-base lg:text-lg")}>
          {course.line}
        </span>
      </span>
    </Link>
  );
}
