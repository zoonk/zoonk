import { MainLearnProvider } from "@/components/learn/main-learn-provider";
import { PUBLIC_CONTAINER_CLASS } from "@/components/public/landing-styles";
import { PublicPage } from "@/components/public/public-page";
import { MapMaker } from "@/components/tools/lazy-tool-boxes";
import { PublicMapView } from "@/components/tools/public-map-view";
import { ClientMessagesProvider } from "@/i18n/client-messages-provider";
import { getPathname } from "@/i18n/navigation";
import { getSharedMindMap } from "@zoonk/core/mind-maps/public-mind-maps";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { cn } from "@zoonk/ui/lib/utils";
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
    <div className="flex max-w-xl flex-col gap-6">
      <h1 className="text-headline text-balance">{t("This map isn't shared anymore")}</h1>
      <MapMaker />
    </div>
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

export default function SharedMapPage(props: Props) {
  return (
    <PublicPage phoneStart>
      <ClientMessagesProvider scope="learn">
        <MainLearnProvider>
          <div className={cn(PUBLIC_CONTAINER_CLASS, "pt-4 pb-20 sm:pt-8 lg:pt-12")}>
            <Suspense fallback={<Skeleton className="aspect-square w-full max-w-2xl rounded-xl" />}>
              <SharedMapBody {...props} />
            </Suspense>
          </div>
        </MainLearnProvider>
      </ClientMessagesProvider>
    </PublicPage>
  );
}
