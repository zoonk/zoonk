import { Field } from "@/components/marketing/poster-field";
import { NotFoundField } from "@/components/public/public-not-found";
import { PublicPage } from "@/components/public/public-page";
import { PublicMapView } from "@/components/tools/public-map-view";
import { ClientMessagesProvider } from "@/i18n/client-messages-provider";
import { getLocalizedUrl } from "@/lib/metadata/localized-url";
import { getPublicMindMap } from "@zoonk/core/mind-maps/public-mind-maps";
import { MainLearnProvider } from "@zoonk/learner-web/components/learn/main-learn-provider";
import { Skeleton } from "@zoonk/ui/components/skeleton";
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
    return <NotFoundField tone="peach" />;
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
    <Field aria-busy="true" first tone="peach">
      <div className="st-wrap st-shared-map">
        <Skeleton className="st-shared-map-picture aspect-square" />
        <div className="st-shared-map-words">
          <Skeleton className="h-14 w-3/4 rounded-xl" />
          <Skeleton className="mt-8 h-11 w-full rounded-lg" />
        </div>
      </div>
    </Field>
  );
}

export default function PublicMapPage(props: Props) {
  return (
    <PublicPage phoneStart tone="peach">
      <ClientMessagesProvider scope="learn">
        <MainLearnProvider>
          <Suspense fallback={<PublicMapSkeleton />}>
            <PublicMapBody {...props} />
          </Suspense>
        </MainLearnProvider>
      </ClientMessagesProvider>
    </PublicPage>
  );
}
