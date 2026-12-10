import { MapMaker } from "@/components/tools/lazy-tool-boxes";
import { getOwnMindMap } from "@zoonk/core/mind-maps/own-mind-maps";
import { getSession } from "@zoonk/core/users/get-session";
import { PAGE_COLUMN_CLASS, PageTitle } from "@zoonk/learn/_components/page";
import { LearnPageBar } from "@zoonk/learn/shell/learn-bar";
import { DetailHero, DetailHeroText } from "@zoonk/ui/components/detail";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { cn } from "@zoonk/ui/lib/utils";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense, cache } from "react";
import { OwnMindMapClient } from "./own-mind-map-client";

type Props = PageProps<"/[lang]/mind-maps/[id]">;

/** One read per request, shared by the title and the page; uncached, since a waiting map changes. */
const readMap = cache(getOwnMindMap);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const [t, { id }] = await Promise.all([getExtracted(), params]);
  const result = await readMap(id);
  const title = result.status === "ready" ? result.mindMap.title : null;
  return { title: title ?? t("Mind map") };
}

/**
 * Another account's map, an unknown id and a guest whose session is gone all meet the same page:
 * no map, and the maker to make one.
 */
async function MapNotFound() {
  const t = await getExtracted();

  return (
    <div className="flex flex-col gap-8">
      <LearnPageBar back={{ href: "/mind-maps", label: t("Mind maps") }} />
      <div className={cn(PAGE_COLUMN_CLASS, "flex max-w-xl flex-col gap-6")}>
        <DetailHero>
          <DetailHeroText>
            <PageTitle>{t("We couldn't find this map")}</PageTitle>
          </DetailHeroText>
        </DetailHero>
        <MapMaker />
      </div>
    </div>
  );
}

async function OwnMindMapBody({ params }: Props) {
  const { id } = await params;
  const [result, session] = await Promise.all([readMap(id), getSession()]);

  if (result.status !== "ready") {
    return <MapNotFound />;
  }

  return (
    <OwnMindMapClient
      guest={session?.user.isAnonymous ?? false}
      key={result.mindMap.id}
      map={result.mindMap}
    />
  );
}

async function OwnMindMapSkeleton() {
  const t = await getExtracted();

  return (
    <div aria-busy="true" className="flex flex-col gap-8">
      <LearnPageBar back={{ href: "/mind-maps", label: t("Mind maps") }} />
      <div className={cn(PAGE_COLUMN_CLASS, "flex max-w-xl flex-col gap-8")}>
        <Skeleton className="h-9 w-2/3 rounded-md" />
        <Skeleton className="aspect-square w-full rounded-xl" />
      </div>
    </div>
  );
}

export default function OwnMindMapPage(props: Props) {
  return (
    <Suspense fallback={<OwnMindMapSkeleton />}>
      <OwnMindMapBody {...props} />
    </Suspense>
  );
}
