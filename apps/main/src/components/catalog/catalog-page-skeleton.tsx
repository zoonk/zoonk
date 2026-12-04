import { Page } from "@zoonk/learn/_components/page";
import { ROUTE_CLASS } from "@zoonk/learn/_components/route-line";
import { PageWithAside } from "@zoonk/learn/shell/learn-shell";
import { LineMarker } from "@zoonk/ui/components/line-marker";
import { PAGE_HEADER_CLASS } from "@zoonk/ui/components/page-header-class";
import { PageTopBar } from "@zoonk/ui/components/page-top";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { cn } from "@zoonk/ui/lib/utils";
import { getExtracted } from "next-intl/server";
import { COURSE_HERO_CLASS } from "./catalog-hero";
import { CatalogPageBar, CatalogVisitorLinks } from "./catalog-page-bar";

type Kind = "chapter" | "course" | "lesson";

const TITLE_WIDTHS: Record<Kind, string[]> = {
  chapter: ["w-3/5"],
  course: ["w-3/5"],
  lesson: ["w-full", "w-1/2"],
};

const LEAD_WIDTHS: Record<Kind, string[]> = {
  chapter: ["w-full", "w-full", "w-2/3"],
  course: ["w-full", "w-full", "w-2/3"],
  lesson: ["w-full", "w-3/4"],
};

const PLAN_WIDTHS = ["w-full", "w-3/4"];

/** Lines of a paragraph, each one line of its text tall. */
function SkeletonLines({ className, widths }: { className: string; widths: string[] }) {
  return widths.map((width, index) => (
    <Skeleton
      className={cn(className, "h-lh rounded-md", index > 0 && "mt-1", width)}
      key={index}
    />
  ));
}

/** The start button and its short note, as `StartBlock` lays them out. */
function StartSkeleton() {
  return (
    <div className="mt-7 flex flex-col items-stretch gap-3 sm:mt-9 sm:flex-row sm:items-center sm:gap-5">
      <Skeleton className="h-11 rounded-lg sm:w-44" />
      <Skeleton className="text-compact mx-auto h-lh w-44 rounded-md sm:mx-0 sm:text-sm" />
    </div>
  );
}

/** A course's mark and subject, then each page's title, lead, plan note and start. */
function HeroSkeleton({ kind }: { kind: Kind }) {
  return (
    <div className={cn(PAGE_HEADER_CLASS, "max-w-column gap-0")}>
      {kind === "course" && (
        <>
          <Skeleton className="size-10 rounded-lg" />
          <Skeleton className="mt-5 h-6 w-24 rounded-md" />
        </>
      )}

      <div className={cn(kind === "course" && "mt-3")}>
        <SkeletonLines className="text-headline" widths={TITLE_WIDTHS[kind]} />
      </div>

      <div className={kind === "lesson" ? "mt-3" : "mt-4"}>
        <SkeletonLines className="text-lead" widths={LEAD_WIDTHS[kind]} />
      </div>

      {kind !== "lesson" && (
        <div className="text-reading mt-4 flex gap-3 leading-snug">
          <LineMarker>
            <Skeleton className="size-4 rounded-sm" />
          </LineMarker>

          <div className="min-w-0 flex-1">
            <SkeletonLines className="text-reading leading-snug" widths={PLAN_WIDTHS} />
          </div>
        </div>
      )}

      <StartSkeleton />
    </div>
  );
}

/**
 * A course, chapter or lesson page before its address is read. A tap on a link to one shows the
 * page from its prefetch, so this shows only on a cold tap or a first visit. `back` is the way back
 * when it doesn't depend on the page.
 */
function CatalogPageSkeletonColumn({
  back,
  kind,
}: {
  back?: { href: string; label: string };
  kind: Kind;
}) {
  return (
    <div
      aria-busy="true"
      className={cn(
        "flex flex-col",
        // A course's title and way back start past its route's line, as on the course page.
        kind === "course" && [ROUTE_CLASS, "sm:**:data-[slot=page-top-start]:ps-(--route-inset)"],
      )}
    >
      {back ? (
        <CatalogPageBar back={back} />
      ) : (
        <PageTopBar
          actions={<CatalogVisitorLinks />}
          back={<Skeleton className="h-5 w-40 max-w-full rounded-md" />}
        />
      )}

      <Page className="gap-16 sm:gap-24">
        <div className={cn(COURSE_HERO_CLASS, kind === "course" && "sm:ps-(--route-inset)")}>
          <HeroSkeleton kind={kind} />
        </div>
      </Page>
    </div>
  );
}

export async function CourseSkeleton() {
  const t = await getExtracted();

  return (
    <CatalogPageSkeletonColumn
      back={{ href: "/courses", label: t("Explore courses") }}
      kind="course"
    />
  );
}

export function ChapterSkeleton() {
  return <CatalogPageSkeletonColumn kind="chapter" />;
}

/** A lesson page lists its chapter's lessons beside it on a wide screen, so the room is kept. */
export async function LessonSkeleton() {
  const t = await getExtracted();

  return (
    <PageWithAside
      aside={<div aria-hidden="true" />}
      asideClassName="hidden min-[72rem]:flex"
      asideLabel={t("Lessons")}
    >
      <CatalogPageSkeletonColumn kind="lesson" />
    </PageWithAside>
  );
}
