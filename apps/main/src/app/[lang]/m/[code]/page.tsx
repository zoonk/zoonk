import { Field, Headline } from "@/components/marketing/poster-field";
import { PublicPage } from "@/components/public/public-page";
import { MapMaker } from "@/components/tools/lazy-tool-boxes";
import { PublicMapView } from "@/components/tools/public-map-view";
import { ClientMessagesProvider } from "@/i18n/client-messages-provider";
import { getSharedMindMap } from "@zoonk/core/mind-maps/public-mind-maps";
import { MainLearnProvider } from "@zoonk/learner-web/components/learn/main-learn-provider";
import { getPathname } from "@zoonk/learner-web/i18n/navigation";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";
import "@/components/public/public-site.css";

type Props = PageProps<"/[lang]/m/[code]">;

/**
 * Generic on purpose: a link's preview in a chat shows no title or picture of a map someone made
 * from their own material, and search engines never list it.
 */
export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted("mindMapMaker");
  const title = t("A mind map shared with you");

  return {
    openGraph: { title, type: "website" },
    robots: { follow: false, index: false },
    title: { absolute: `${title} | Zoonk` },
  };
}

async function NotShared() {
  const t = await getExtracted("mindMapMaker");

  return (
    <Field first tone="peach">
      <div className="st-wrap st-room">
        <Headline as="h1">{t("This map isn’t shared anymore")}</Headline>
        <div className="mt-10 max-w-xl">
          <MapMaker />
        </div>
      </div>
    </Field>
  );
}

async function SharedMapBody({ params }: Props) {
  const { code, lang } = await params;
  const result = await getSharedMindMap(code);

  if (result.status !== "ready") {
    return <NotShared />;
  }

  const { image, outline, title } = result.mindMap;
  const url = getPathname({ href: `/m/${code}/image`, locale: lang });

  return (
    <PublicMapView
      image={image && { ...image, thumbnailUrl: `${url}?size=thumbnail`, url }}
      outline={outline}
      save={null}
      title={title}
    />
  );
}

function SharedMapSkeleton() {
  return (
    <Field aria-busy="true" first tone="peach">
      <div className="st-wrap st-shared-map">
        <Skeleton className="st-shared-map-picture aspect-square" />
      </div>
    </Field>
  );
}

export default function SharedMapPage(props: Props) {
  return (
    <PublicPage phoneStart tone="peach">
      <ClientMessagesProvider scope="learn">
        <MainLearnProvider>
          <Suspense fallback={<SharedMapSkeleton />}>
            <SharedMapBody {...props} />
          </Suspense>
        </MainLearnProvider>
      </ClientMessagesProvider>
    </PublicPage>
  );
}
