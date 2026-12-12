"use client";

import { buttonVariants } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { PageWithAside } from "../shell/learn-shell";
import { EnterLink } from "./enter-button";
import {
  MEASURED_CLASS,
  PAGE_COLUMN_CLASS,
  type PageMeasure,
  PageSection,
  PageSectionHeader,
  PageSectionTitle,
  pageMeasureClass,
} from "./page";

/** `bottomBar` is the page's `BottomBar`: with an aside it pins over the main column only. */
export function DetailLayout({
  aside,
  asideClassName,
  asideLabel = "",
  bar,
  bottomBar,
  children,
  className,
  keepsAsideRoom = false,
  measure,
  ...props
}: React.ComponentProps<"article"> & {
  aside?: React.ReactNode;
  asideClassName?: string;
  asideLabel?: string;
  bar?: React.ReactNode;
  bottomBar?: React.ReactNode;
  keepsAsideRoom?: boolean;
  measure?: PageMeasure;
}) {
  const beside = Boolean(aside) || keepsAsideRoom;

  const page = (
    <article
      // Under 72rem the aside follows it in one column, so it can't take the room a short page leaves.
      className={cn("flex min-w-0 flex-col", beside ? "min-[72rem]:flex-1" : "flex-1")}
      {...props}
    >
      {bar}
      <div
        className={cn(
          PAGE_COLUMN_CLASS,
          "flex flex-col gap-8",
          measure && MEASURED_CLASS,
          className,
        )}
        data-slot="detail-layout"
      >
        {children}
      </div>
    </article>
  );

  const layout = beside ? (
    <PageWithAside
      aside={aside}
      asideClassName={asideClassName}
      asideLabel={asideLabel}
      bottomBar={bottomBar}
      keepsAsideRoom={keepsAsideRoom}
    >
      {page}
    </PageWithAside>
  ) : (
    <>
      {page}
      {bottomBar}
    </>
  );

  return measure ? (
    <div className={cn("contents", pageMeasureClass(measure))}>{layout}</div>
  ) : (
    layout
  );
}

export function DetailAside({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      className={cn("flex min-w-0 flex-col gap-5", className)}
      data-slot="detail-aside"
      {...props}
    />
  );
}

export function DetailContent({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      className={cn("flex min-w-0 flex-col gap-8", className)}
      data-slot="detail-content"
      {...props}
    />
  );
}

export const DETAIL_PRIMARY_CLASS = cn(
  buttonVariants({ size: "lg" }),
  "min-w-0 flex-1 md:flex-none md:px-5 @max-[12rem]/bottom-bar:px-[4px]",
);

export function DetailContinueLink({
  href,
  lessonWritten,
  started,
}: {
  href: string;
  lessonWritten?: boolean;
  started: boolean;
}) {
  const t = useExtracted();

  return (
    <EnterLink
      className={DETAIL_PRIMARY_CLASS}
      href={href}
      lessonWritten={lessonWritten}
      prefetch={lessonWritten === false ? "auto" : true}
      size="lg"
    >
      {started
        ? t("Continue")
        : t({
            description: "[start-button] Button that starts a learning activity.",
            message: "Start",
          })}
    </EnterLink>
  );
}

export function DetailAsideSection({
  children,
  className,
  detail,
  title,
  titleId,
}: {
  children: React.ReactNode;
  className?: string;
  detail?: React.ReactNode;
  title: string;
  titleId: string;
}) {
  return (
    <PageSection aria-labelledby={titleId} className={cn("gap-2.5", className)}>
      <PageSectionHeader>
        <PageSectionTitle id={titleId}>{title}</PageSectionTitle>
        {detail && (
          <span className="text-muted-foreground font-mono text-xs tabular-nums">{detail}</span>
        )}
      </PageSectionHeader>
      {children}
    </PageSection>
  );
}

export function DetailProperties({ children }: { children: React.ReactNode }) {
  return <dl className="flex flex-col">{children}</dl>;
}

export function DetailProperty({
  children,
  label,
  mono = false,
}: {
  children: React.ReactNode;
  label: string;
  mono?: boolean;
}) {
  return (
    <div className="text-compact flex min-h-8.5 items-center justify-between gap-3">
      <dt className="text-muted-foreground min-w-0 truncate">{label}</dt>
      <dd className={cn("min-w-0 text-right", mono && "font-mono tabular-nums")}>{children}</dd>
    </div>
  );
}
