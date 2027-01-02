import { type LessonIcon } from "@zoonk/core/library/icons/lesson-icon-contract";
import { cn } from "@zoonk/ui/lib/utils";
import { LearnLink } from "../learn-link";
import { type Ground, getGround } from "./ground";
import { LessonPicture } from "./lesson-picture";
import { pictureColumns } from "./picture-columns";

/** In rem: five, six or seven of them beside a sidebar on a laptop. */
const LEAST = { large: 13, medium: 11, small: 9.25 } as const;

/** `small` is for more courses than somebody sees at a glance. `isRow` keeps one shelf of several to a row on a phone, which scrolls sideways. */
export function CourseShelf({
  className,
  isRow = false,
  size = "large",
  style,
  ...props
}: React.ComponentProps<"ul"> & { isRow?: boolean; size?: keyof typeof LEAST }) {
  return (
    <ul
      className={cn(
        "grid gap-y-7",
        isRow &&
          "max-sm:-mx-(--page-gutter,0px) max-sm:flex max-sm:scrollbar-none max-sm:overflow-x-auto max-sm:px-(--page-gutter,0px) max-sm:*:w-[42%] max-sm:*:shrink-0",
        className,
      )}
      data-slot="course-shelf"
      style={{ ...pictureColumns({ least: LEAST[size] }), ...style }}
      {...props}
    />
  );
}

const PICTURE_SIZE = 160;

/** A course's picture on its ground, as large as the box it's given: on its shelf, or beside its own title. */
export function CourseArt({
  art,
  children,
  className,
  ground = "neutral",
  isDraft = false,
  loading,
  photo,
  picture,
  style,
  ...props
}: React.ComponentProps<"span"> & {
  /** In the picture's place, such as a flag or a page of a document. */
  art?: React.ReactNode;
  ground?: Ground;
  /** A line drawing with no color, until it's ready. */
  isDraft?: boolean;
  loading?: "lazy";
  /** One somebody added, in the sticker's place. */
  photo?: string | null;
  picture: LessonIcon | null;
}) {
  const tint = getGround(isDraft ? "neutral" : ground);

  return (
    <span
      className={cn(
        "relative grid aspect-3/2 place-items-center overflow-hidden rounded-xl",
        tint.className,
        className,
      )}
      data-slot="course-art"
      style={{ ...tint.style, ...style }}
      {...props}
    >
      {art}
      {!art && photo && (
        // oxlint-disable-next-line next/no-img-element -- The packages have no image service; a photo is stored small.
        <img
          alt=""
          className={cn("absolute inset-0 size-full object-cover", isDraft && "grayscale")}
          decoding="async"
          src={photo}
        />
      )}
      {!art && !photo && (
        <span
          className="absolute flex aspect-square rotate-4 items-center justify-center"
          style={{ insetBlock: "16%" }}
        >
          <LessonPicture
            className="text-muted-foreground size-full"
            drawn={isDraft}
            loading={loading}
            picture={picture}
            size={PICTURE_SIZE}
          />
        </span>
      )}
      {children}
    </span>
  );
}

const OPEN_CLASS =
  "focus-visible:after:ring-ring/50 outline-none after:absolute after:inset-0 after:rounded-xl focus-visible:after:ring-[3px]";

/** The picture answers a press on any part of the course. */
const PRESSABLE_CLASS =
  "after:bg-foreground after:absolute after:inset-0 after:opacity-0 after:transition-opacity group-active/course:after:opacity-8 [@media(hover:hover)]:group-hover/course:after:opacity-4";

/** A course on a `CourseShelf`: its picture, its name and one thing under it. */
export function CourseCover({
  children,
  chip,
  mark,
  open,
  title,
  ...art
}: Pick<
  React.ComponentProps<typeof CourseArt>,
  "art" | "ground" | "isDraft" | "photo" | "picture"
> & {
  /** Under its name: one thing, or one at each end. */
  children?: React.ReactNode;
  /** In its first corner, such as "Draft" (`CourseChip`). */
  chip?: React.ReactNode;
  /** In its last corner, such as an icon. */
  mark?: React.ReactNode;
  /** Left out, it can't be pressed. */
  open?: { href: string } | { onClick: () => void };
  title: string;
}) {
  return (
    <li className="group/course relative flex min-w-0 flex-col" data-slot="course-cover">
      <CourseArt className={open && PRESSABLE_CLASS} {...art}>
        {chip && (
          <span className="absolute top-2 z-10 flex" style={{ insetInlineStart: "0.5rem" }}>
            {chip}
          </span>
        )}
        {mark && (
          <span
            className="text-muted-foreground absolute top-2.5 z-10 flex"
            style={{ insetInlineEnd: "0.625rem" }}
          >
            {mark}
          </span>
        )}
      </CourseArt>
      <span className="long-words mt-3 text-sm font-medium text-balance wrap-anywhere">
        {open && "href" in open && (
          <LearnLink className={OPEN_CLASS} href={open.href}>
            {title}
          </LearnLink>
        )}
        {open && "onClick" in open && (
          <button className={cn(OPEN_CLASS, "text-start")} onClick={open.onClick} type="button">
            {title}
          </button>
        )}
        {!open && title}
      </span>
      {children && (
        <span className="text-muted-foreground mt-1.5 flex min-h-5 items-center justify-between gap-3 text-xs">
          {children}
        </span>
      )}
    </li>
  );
}

/** What a course waits for a person to do, such as reading a draft. */
export function CourseChip({ className, ...props }: React.ComponentProps<"span">) {
  return (
    <span
      className={cn(
        "bg-warning/20 text-warning-text text-2xs inline-flex h-5.5 items-center gap-1 rounded-sm px-2 font-medium [&_svg]:size-3",
        className,
      )}
      data-slot="course-chip"
      {...props}
    />
  );
}
