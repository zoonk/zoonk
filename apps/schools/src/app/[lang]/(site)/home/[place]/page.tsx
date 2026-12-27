import { HomePage, getHomeMetadata } from "@/components/site/home-page";
import { NotFoundPage } from "@/components/site/not-found-page";
import { PRICED_PLACES, findPricedPlace } from "@/lib/price-place";
import {
  NotFoundPage as NotFoundAnswer,
  getNotFoundMetadata,
} from "@zoonk/learner-web/components/errors/not-found-page";
import { type Metadata } from "next";

type Props = PageProps<"/[lang]/home/[place]">;

export const ensureStatic = "navigation";

export const instant = { unstable_disableValidation: true };

export function generateStaticParams() {
  return PRICED_PLACES.map((place) => ({ place }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const place = findPricedPlace((await params).place);
  return place ? getHomeMetadata() : getNotFoundMetadata();
}

/** What the proxy serves at `/` to a visitor who pays this place's prices. */
export default async function HomeInPlace({ params }: Props) {
  const place = findPricedPlace((await params).place);

  return place ? (
    <HomePage place={place} />
  ) : (
    <NotFoundAnswer>
      <NotFoundPage />
    </NotFoundAnswer>
  );
}
