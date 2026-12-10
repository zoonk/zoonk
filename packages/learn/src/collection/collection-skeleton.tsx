import { DetailHero, DetailHeroText, DetailTitle } from "@zoonk/ui/components/detail";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { useExtracted } from "next-intl";
import { DetailContent, DetailLayout } from "../_components/detail-page";
import { PageSection, PageSectionHeader, PageSectionTitle } from "../_components/page";
import { CollectionBar } from "./collection-screen";

const TILES = 12;

/** The page's title and the grid's shape while the collection is read. */
export function CollectionSkeleton() {
  const t = useExtracted();

  return (
    <DetailLayout aria-busy="true" bar={<CollectionBar />} className="flex-1" measure="column">
      <DetailHero>
        <DetailHeroText>
          <DetailTitle>{t("Collection")}</DetailTitle>
        </DetailHeroText>
      </DetailHero>

      <DetailContent>
        <div className="flex justify-center">
          <Skeleton className="h-44 w-36 rounded-full" />
        </div>

        <PageSection>
          <PageSectionHeader>
            <PageSectionTitle>{t("Glasses")}</PageSectionTitle>
          </PageSectionHeader>
          <div className="grid grid-cols-4 gap-3 sm:grid-cols-6">
            {Array.from({ length: TILES }, (_, index) => (
              <Skeleton className="aspect-square rounded-xl" key={index} />
            ))}
          </div>
        </PageSection>
      </DetailContent>
    </DetailLayout>
  );
}
