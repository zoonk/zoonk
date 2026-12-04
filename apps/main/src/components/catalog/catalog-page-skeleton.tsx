import { Page } from "@zoonk/learn/_components/page";
import { PageWithAside } from "@zoonk/learn/shell/learn-shell";
import { PAGE_HEADER_CLASS } from "@zoonk/ui/components/page-header-class";
import { PageTopBar } from "@zoonk/ui/components/page-top";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { cn } from "@zoonk/ui/lib/utils";
import { getExtracted } from "next-intl/server";
import { COURSE_HERO_CLASS } from "./catalog-hero";
import { CatalogPageBar } from "./catalog-page-bar";

/**
 * A course, chapter or lesson page before its address is read: the bar, then the first screen's
 * title, lead and start button. A tap on a link to one shows the page from its prefetch, so this
 * shows only when the tap comes first. `back` is the way back when it doesn't depend on the page.
 */
async function CatalogPageSkeletonColumn({ back }: { back?: { href: string; label: string } }) {
  return (
    <div aria-busy="true" className="flex flex-col">
      {back ? (
        <CatalogPageBar back={back} />
      ) : (
        <PageTopBar back={<Skeleton className="h-5 w-40 max-w-full" />} />
      )}

      <Page className="gap-16 sm:gap-24">
        <div className={COURSE_HERO_CLASS}>
          <div className={cn(PAGE_HEADER_CLASS, "max-w-column gap-0")}>
            <Skeleton className="text-headline w-full rounded-md">{" "}</Skeleton>
            <Skeleton className="text-headline mt-1 w-2/3 rounded-md">{" "}</Skeleton>
            <Skeleton className="text-lead mt-4 w-full">{" "}</Skeleton>
            <Skeleton className="text-lead mt-1 w-4/5">{" "}</Skeleton>
            <Skeleton className="mt-8 h-11 w-full rounded-lg sm:w-56" />
          </div>
        </div>
      </Page>
    </div>
  );
}

export async function CourseSkeleton() {
  const t = await getExtracted();
  return <CatalogPageSkeletonColumn back={{ href: "/courses", label: t("Explore courses") }} />;
}

export function ChapterSkeleton() {
  return <CatalogPageSkeletonColumn />;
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
      <CatalogPageSkeletonColumn />
    </PageWithAside>
  );
}
