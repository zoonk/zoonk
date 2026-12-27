import { NotFoundPage } from "@/components/site/not-found-page";
import { PricingPage, getPricingMetadata } from "@/components/site/pricing-page";
import { PRICED_PLACES, findPricedPlace } from "@/lib/price-place";
import {
  NotFoundPage as NotFoundAnswer,
  getNotFoundMetadata,
} from "@zoonk/learner-web/components/errors/not-found-page";
import { type Metadata } from "next";

type Props = PageProps<"/[lang]/pricing/[place]">;

export const ensureStatic = "navigation";

export const instant = { unstable_disableValidation: true };

export function generateStaticParams() {
  return PRICED_PLACES.map((place) => ({ place }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const place = findPricedPlace((await params).place);
  return place ? getPricingMetadata(place) : getNotFoundMetadata();
}

/** What the proxy serves at `/pricing` to a visitor who pays this place's prices. */
export default async function PricingInPlace({ params }: Props) {
  const place = findPricedPlace((await params).place);

  return place ? (
    <PricingPage place={place} />
  ) : (
    <NotFoundAnswer>
      <NotFoundPage />
    </NotFoundAnswer>
  );
}
