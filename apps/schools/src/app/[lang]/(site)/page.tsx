import { HomePage, getHomeMetadata } from "@/components/site/home-page";
import { DEFAULT_PRICE_PLACE } from "@/lib/price-place";

export const ensureStatic = "navigation";

export const generateMetadata = () => getHomeMetadata();

/** The proxy serves visitors who pay other prices their own copy of it. */
export default function Home() {
  return <HomePage place={DEFAULT_PRICE_PLACE} />;
}
