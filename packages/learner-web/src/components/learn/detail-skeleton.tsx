import {
  MEASURED_CLASS,
  PAGE_COLUMN_CLASS,
  type PageMeasure,
  PageTitle,
  pageMeasureClass,
} from "@zoonk/learn/_components/page";
import { PageWithAside } from "@zoonk/learn/shell/learn-shell";
import { BottomBarSkeleton } from "@zoonk/ui/components/bottom-bar";
import { DetailHero, DetailHeroText } from "@zoonk/ui/components/detail";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { Spinner } from "@zoonk/ui/components/spinner";
import { cn } from "@zoonk/ui/lib/utils";
import { getExtracted } from "next-intl/server";
import { JourneyPageBar } from "./journey-page-bar";

/**
 * The bar, title and a loading cue: everything under a detail page's title takes the room the
 * learner's data decides, so it appears with the page instead of moving when it arrives.
 */
export async function DetailSkeleton({
  aside = true,
  bar,
  bottomBar = false,
  measure,
  title,
}: {
  aside?: boolean;
  bar?: React.ReactNode;
  /** The page usually pins a main action at its bottom, so the bar holds its room from the start. */
  bottomBar?: boolean;
  measure?: PageMeasure;
  /** The page's own title when it's always the same words. */
  title?: string;
}) {
  const t = await getExtracted();

  const column = (
    <div aria-busy="true" className="flex flex-col">
      {bar ?? <JourneyPageBar />}
      <div
        className={cn(
          PAGE_COLUMN_CLASS,
          "flex flex-col",
          measure && [pageMeasureClass(measure), MEASURED_CLASS],
        )}
      >
        <DetailHero>
          <DetailHeroText>
            {title ? (
              <PageTitle>{title}</PageTitle>
            ) : (
              <Skeleton className="text-title h-lh w-72 max-w-full rounded-md" />
            )}
          </DetailHeroText>
        </DetailHero>
        <Spinner aria-label={t("Loading")} className="text-muted-foreground mx-auto my-6 size-5" />
      </div>
    </div>
  );

  const pinned = bottomBar && <BottomBarSkeleton />;

  if (!aside) {
    return (
      <>
        {column}
        {pinned}
      </>
    );
  }

  return (
    <PageWithAside aside={<div aria-hidden="true" />} asideLabel={t("Loading")} bottomBar={pinned}>
      {column}
    </PageWithAside>
  );
}
