import { BOTTOM_BAR_ROOM_CLASS, BottomBar } from "@zoonk/ui/components/bottom-bar";
import { SidebarToggleRoom } from "@zoonk/ui/components/sidebar-toggle";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { cn } from "@zoonk/ui/lib/utils";
import { useId } from "react";
import { TaskAsideScroll } from "./aside-scroll";
import { PageSectionTitle } from "./page";

/** A column inside a task's body, such as a lesson step in mistake practice, is already in its gutter. */
export const TASK_COLUMN_CLASS =
  "max-w-column mx-auto w-full px-[16px] in-data-[slot=task-body]:px-0";

/**
 * A task's gutter: 16px, and the frame's inset from `lg` (`--spacing-frame`). Set on the bar's row and
 * on what sits level with it, never above the bar, which would pull it out by its margin.
 */
export const TASK_GUTTER_CLASS = "[--page-gutter:16px] lg:[--page-gutter:var(--spacing-frame)]";

/** The bar's row on the task's column: the gutter at its sides and over and under its buttons. */
const TASK_BAR_ROW_CLASS = cn(
  "max-w-column mx-auto w-full lg:max-w-none lg:@max-[18rem]/bottom-bar:p-[16px] lg:@max-[18rem]/bottom-bar:pb-[max(16px,var(--page-safe-bottom))]",
  TASK_GUTTER_CLASS,
);

export function TaskBody({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      className={cn(TASK_COLUMN_CLASS, "flex flex-1 flex-col gap-6 pt-4 pb-8", className)}
      data-slot="task-body"
      {...props}
    />
  );
}

export const TASK_HEADER_BAR_CLASS =
  "task-header-row grid w-full grid-cols-[1fr_minmax(0,auto)_1fr] items-center gap-2 px-[16px] py-2 data-lesson:[--reserve:calc(2*var(--task-control)-14px)] lg:px-frame xl:py-3";

/** A task's title, wherever its header shows one: one line, so a long title never moves what's under the bar. */
export const TASK_TITLE_CLASS = "text-foreground max-w-full truncate text-sm leading-5 font-medium";

/**
 * The middle sits on the bar's middle while it fits there; a long title takes the room up to the
 * buttons and is cut short, as a system bar's title is.
 */
export function TaskHeaderMiddle({ className, ...props }: React.ComponentProps<"div">) {
  const base = "col-start-2 row-start-1 flex min-w-0 items-center justify-center text-center";
  return <div className={cn(base, className)} {...props} />;
}

export const TASK_HEADER_SIDE_CLASS = {
  end: "col-start-3 row-start-1 flex min-h-9 w-max min-w-[var(--reserve,var(--task-control))] items-center justify-end justify-self-end lg:self-start lg:*:-my-1 lg:group-data-aside/task:without-aside:[&_.edge:has(~[data-slot=sidebar-toggle-room])]:me-0",
  start:
    "col-start-1 row-start-1 flex min-h-9 w-max items-center justify-self-start lg:self-start lg:*:-my-1 [&_[data-slot=task-close]]:-translate-x-[min(0.125rem,2px)] rtl:[&_[data-slot=task-close]]:translate-x-[min(0.125rem,2px)]",
} as const;

/**
 * The aside's toggle holds the window's corner, on the aside's header while it's open, so pressing
 * it moves nothing under the hand. The header's other controls stay with the task's content.
 */
/**
 * With the aside collapsed, the window's corner is the bar's end, so the bar keeps the toggle's
 * room there and what comes before it gives the edge up to it.
 */
export const TASK_ASIDE_TOGGLE_ROOM_CLASS =
  "hidden lg:group-data-aside/task:without-aside:inline-flex";

export const TASK_ASIDE_TOGGLE_CLASS =
  "fixed top-(--task-top) right-0 z-40 hidden h-(--task-bar) items-center pr-frame lg:group-data-aside/task:flex";

/** The kit's bottom bar on a task's column, its band included. */
export function TaskActionBar(props: Omit<React.ComponentProps<typeof BottomBar>, "className">) {
  return <BottomBar className={TASK_BAR_ROW_CLASS} data-column="task" {...props} />;
}

export { BottomBarActions as TaskActions } from "@zoonk/ui/components/bottom-bar";
export { TASK_MAIN_ACTION_CLASS, TASK_WRAPPING_ACTION_CLASS } from "./task-action-class";

/** A button's bare text can't shrink below its longest word, so a word wider than the whole line would spill out. */
export function TaskActionLabel({ children }: { children: React.ReactNode }) {
  return <span className="min-w-0 wrap-break-word">{children}</span>;
}

export const TASK_OPTION_CLASS = "w-full lg:w-auto";

export const TASK_BACK_ACTION_CLASS = "size-11 shrink-0 lg:mr-auto";

export type TaskAsideWidth = "default" | "half";

const ASIDE_WIDTH_CLASS: Record<TaskAsideWidth, string> = {
  default: "lg:[--task-aside:min(18.75rem,40vw)] xl:[--task-aside:min(20rem,40vw)]",
  half: "lg:[--task-aside:min(40rem,50%)]",
};

/**
 * `--task-bar` is the header row's height (36px buttons in `py-2`, `py-3` from `xl`) and
 * `--task-aside-bottom` the action bar (its 44px row, the inset over and under it and its hairline), or the buddy's dock when it's taller.
 * Lay out what depends on the aside with the `with-aside` and `without-aside` variants, not `lg`:
 * once the learner collapses it from the header (`TaskHeaderSide`), the task lays out as below `lg`.
 */
export function getTaskAsideRootProps({ width = "default" }: { width?: TaskAsideWidth } = {}) {
  return {
    className: cn(
      "group/task with-aside:pr-(--task-aside)",
      "[--task-aside-inset:calc(var(--task-aside-bottom)+var(--task-bottom))] [--task-bottom:0px] [--task-top:0px]",
      "lg:[--task-aside-bottom:max(calc(2*var(--spacing-frame)+2.75rem+1px),var(--task-dock,0px))] lg:[--task-bar:3.25rem] xl:[--task-bar:3.75rem]",
      ASIDE_WIDTH_CLASS[width],
    ),
    "data-aside": width,
  };
}

const TASK_ASIDE_RAIL_CLASS =
  "border-border lg:fixed lg:top-(--task-top) lg:right-0 lg:bottom-(--task-bottom) lg:w-(--task-aside) lg:border-l";

export const TASK_ASIDE_PLACE_CLASS = "lg:fixed lg:right-0 lg:w-[calc(var(--task-aside)-1px)]";

/**
 * The aside's top row, for its header and for a panel drawn over the aside. The aside's toggle sits
 * over the row's end (`TASK_ASIDE_TOGGLE_CLASS`), so the row leaves it that room. A long title
 * wraps from a first line level with the toggle and the row grows, so the panel says its whole name.
 */
export const TASK_ASIDE_HEADER_CLASS =
  "px-frame flex min-h-13 shrink-0 items-center justify-between gap-3 pr-16 xl:min-h-15";

function TaskAsideHeader({
  className,
  meta,
  title,
  titleId,
}: {
  className?: string;
  meta?: React.ReactNode;
  title?: React.ReactNode;
  titleId?: string;
}) {
  return (
    <div
      className={cn(TASK_ASIDE_HEADER_CLASS, "items-start py-4 xl:py-5", className)}
      data-slot="task-aside-header"
    >
      {title && (
        <PageSectionTitle className="min-w-0 text-pretty" id={titleId}>
          {title}
        </PageSectionTitle>
      )}
      {meta && (
        <p className="text-muted-foreground ml-auto flex shrink-0 items-center self-center font-mono text-xs tabular-nums empty:hidden">
          {meta}
        </p>
      )}
    </div>
  );
}

export function TaskAside({
  children,
  footer,
  label,
  meta,
  title,
}: {
  children?: React.ReactNode;
  footer?: React.ReactNode;
  label: string;
  meta?: React.ReactNode;
  title?: React.ReactNode;
}) {
  const titleId = useId();

  return (
    <aside
      aria-label={label}
      className={cn(
        "task-aside bg-background with-aside:flex with-aside:flex-col with-aside:pb-(--task-aside-bottom) @container/task-aside hidden",
        TASK_ASIDE_RAIL_CLASS,
      )}
      data-slot="task-aside"
      id={title ? undefined : titleId}
    >
      <TaskAsideHeader meta={meta} title={title} titleId={titleId} />

      <TaskAsideScroll
        className="px-frame flex min-h-0 flex-1 flex-col gap-8 overflow-y-auto pb-6"
        data-slot="task-aside-body"
      >
        {children}
      </TaskAsideScroll>

      {footer && (
        <div
          className={cn(
            "bg-background px-frame flex flex-col gap-2 lg:bottom-0",
            TASK_ASIDE_PLACE_CLASS,
            TASK_GUTTER_CLASS,
            BOTTOM_BAR_ROOM_CLASS,
          )}
          data-slot="task-aside-footer"
        >
          {footer}
        </div>
      )}
    </aside>
  );
}

/**
 * Nothing between it and the task's root may set a transform, which would hold it in place. Its top
 * padding is the body's plus the header's hairline, so both columns start on one line.
 */
export function TaskAsideContent({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <TaskAsideScroll
      className={cn(
        "with-aside:top-[calc(var(--task-bar)+var(--task-top))] with-aside:right-0 with-aside:bottom-(--task-aside-inset) with-aside:w-[calc(var(--task-aside)-1px)] with-aside:group-has-data-aside-cover/task:invisible with-aside:group-data-aside/task:fixed with-aside:group-data-aside/task:z-30 with-aside:group-data-aside/task:overflow-y-auto with-aside:group-data-aside/task:px-frame with-aside:group-data-aside/task:pt-[calc(--spacing(4)+1px)] with-aside:group-data-aside/task:pb-6",
        className,
      )}
      data-slot="task-aside-content"
      {...props}
    />
  );
}

export function TaskAsideSection({
  children,
  className,
  title,
}: {
  children: React.ReactNode;
  className?: string;
  title?: React.ReactNode;
}) {
  return (
    <section className={cn("flex flex-col gap-2", className)} data-slot="task-aside-section">
      {title && <PageSectionTitle>{title}</PageSectionTitle>}
      {children}
    </section>
  );
}

const USUAL_OPTIONS = 4;

/** A question while it loads: its title and its options, on the gaps the real ones keep. */
export function QuestionSkeleton({ options = USUAL_OPTIONS }: { options?: number }) {
  return (
    <>
      <Skeleton className="h-7 w-5/6" />
      <div className="flex flex-col gap-2.5">
        {Array.from({ length: options }, (_, index) => (
          <Skeleton className="h-12 w-full rounded-xl" key={index} />
        ))}
      </div>
    </>
  );
}

export function TaskSkeleton({
  actions,
  aside,
  children,
  menu = false,
  progress = false,
  title,
}: {
  actions?: React.ReactNode;
  /** `true` keeps an empty aside until the screen arrives. */
  aside?: React.ReactNode;
  children: React.ReactNode;
  menu?: boolean | "lesson";
  progress?: boolean;
  title?: React.ReactNode;
}) {
  const root = aside ? getTaskAsideRootProps() : null;

  return (
    <main
      className={cn("flex min-h-dvh flex-col", root?.className)}
      data-aside={root?.["data-aside"]}
    >
      <div className="border-b border-transparent">
        <div className={TASK_HEADER_BAR_CLASS} data-lesson={menu === "lesson" ? "" : undefined}>
          <div className={TASK_HEADER_SIDE_CLASS.start}>
            <Skeleton className="ms-[-12px] size-(--task-control) rounded-lg lg:-ms-2.5 lg:size-10" />
          </div>
          <TaskHeaderMiddle>{title}</TaskHeaderMiddle>
          <div className={TASK_HEADER_SIDE_CLASS.end}>
            {menu && (
              <Skeleton
                className={cn(
                  "me-[-14px] size-(--task-control) rounded-lg lg:-me-3 lg:size-10",
                  aside && "lg:without-aside:me-0",
                )}
              />
            )}
            {aside && <SidebarToggleRoom className={TASK_ASIDE_TOGGLE_ROOM_CLASS} />}
          </div>
          {aside && (
            <div className={TASK_ASIDE_TOGGLE_CLASS}>
              <SidebarToggleRoom>
                <Skeleton className="absolute -inset-px rounded-lg" />
              </SidebarToggleRoom>
            </div>
          )}
        </div>

        {progress && (
          <div className={cn(TASK_COLUMN_CLASS, "pb-1")}>
            <Skeleton className="h-1 w-full rounded-xs" />
          </div>
        )}
      </div>

      <div className={cn(TASK_COLUMN_CLASS, "flex flex-1 flex-col gap-4 pt-4 pb-8")}>
        {children}
      </div>

      <div className="scroll-hairline-bar border-t">
        <div
          className={cn(
            TASK_BAR_ROW_CLASS,
            "flex gap-2 px-(--page-gutter) lg:justify-end",
            BOTTOM_BAR_ROOM_CLASS,
          )}
        >
          {actions}
          <Skeleton className="h-11 w-full rounded-lg lg:w-40" />
        </div>
      </div>

      {aside && (
        <div
          className={cn("with-aside:flex px-frame hidden flex-col gap-4", TASK_ASIDE_RAIL_CLASS)}
        >
          {aside !== true && (
            <>
              <div className="flex h-13 shrink-0 items-center xl:h-15">
                <Skeleton className="h-3 w-28" />
              </div>
              {aside}
            </>
          )}
        </div>
      )}
    </main>
  );
}

/**
 * What stopped a task, in the screen's own words: its mark, the title and at most one line. Its way
 * on is the task's bar.
 */
export function TaskStopMessage({
  description,
  heading: Heading = "h2",
  icon,
  title,
}: {
  description?: string;
  heading?: "h1" | "h2";
  icon: React.ReactNode;
  title: string;
}) {
  return (
    <>
      {/* Lucide draws 2px inside its box, so the mark's ink starts on the title's edge. */}
      <span className="text-muted-foreground -ms-0.5 flex [&_svg]:size-6">{icon}</span>
      <div className="flex flex-col gap-2" role="status">
        <Heading className="text-title">{title}</Heading>
        {description && <p className="text-muted-foreground text-sm">{description}</p>}
      </div>
    </>
  );
}
