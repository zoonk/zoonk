import { MainLearnProvider } from "@/components/learn/main-learn-provider";
import { PUBLIC_CONTAINER_CLASS } from "@/components/public/landing-styles";
import { NotFoundMessage } from "@/components/public/not-found-message";
import { PublicPage } from "@/components/public/public-page";
import { PublicMapView } from "@/components/tools/public-map-view";
import { ClientMessagesProvider } from "@/i18n/client-messages-provider";
import { getLocalizedUrl } from "@/lib/metadata/localized-url";
import { getPublicMindMap } from "@zoonk/core/mind-maps/public-mind-maps";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { cn } from "@zoonk/ui/lib/utils";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense, cache } from "react";
import "@/components/public/public-site.css";

type Props = PageProps<"/[lang]/map/[slug]">;

/** One read per request, shared by the metadata and the page; a map still being drawn changes. */
const readMap = cache(async (slug: string) => {
  const result = await getPublicMindMap(decodeURIComponent(slug));
  return result.status === "ready" ? result.mindMap : null;
});

/**
 * Search engines list a map only once it's `indexable` (a general topic, its picture checked, asked
 * for by more than one account), at its own language's address.
 */
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const [{ lang, slug }, t] = await Promise.all([params, getExtracted("mindMapMaker")]);
  const map = await readMap(slug);

  if (!map) {
    return { robots: { follow: false, index: false } };
  }

  const href = `/map/${map.slug}`;

  const title = t({
    description:
      "A public mind map page's title in search results and the browser tab. {title} is the map's title.",
    message: "{title}: a mind map",
    values: { title: map.title },
  });

  const description = map.outline?.centralIdea ?? title;

  const images = map.image
    ? [{ alt: title, height: map.image.height, url: map.image.url, width: map.image.width }]
    : undefined;

  return {
    alternates: { canonical: getLocalizedUrl({ href, language: map.language }) },
    description,
    openGraph: { description, images, title, type: "article" },
    robots: map.indexable && map.language === lang ? undefined : { follow: true, index: false },
    title: { absolute: `${title} | Zoonk` },
  };
}

async function PublicMapBody({ params }: Props) {
  const { slug } = await params;
  const map = await readMap(slug);

  if (!map) {
    return <NotFoundMessage underHeader />;
  }

  return (
    <PublicMapView
      image={map.image}
      outline={map.outline}
      save={{ slug: map.slug }}
      title={map.title}
    />
  );
}

function PublicMapSkeleton() {
  return (
    <div aria-busy="true" className="grid gap-10 lg:grid-cols-12 lg:gap-x-12">
      <Skeleton className="aspect-square w-full rounded-xl lg:col-span-7" />
      <div className="flex flex-col gap-4 lg:col-span-5">
        <Skeleton className="h-10 w-3/4 rounded-md" />
        <Skeleton className="h-11 w-full rounded-lg" />
      </div>
    </div>
  );
}

export default function PublicMapPage(props: Props) {
  return (
    <PublicPage phoneStart>
      <ClientMessagesProvider scope="learn">
        <MainLearnProvider>
          <div className={cn(PUBLIC_CONTAINER_CLASS, "pt-4 pb-20 sm:pt-8 lg:pt-12")}>
            <Suspense fallback={<PublicMapSkeleton />}>
              <PublicMapBody {...props} />
            </Suspense>
          </div>
        </MainLearnProvider>
      </ClientMessagesProvider>
    </PublicPage>
  );
}
