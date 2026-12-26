import { HomePage, getHomeMetadata } from "@/components/pages/home-page";
import { DEFAULT_CURRENCY } from "@zoonk/utils/currency";

export const ensureStatic = "navigation";

export const generateMetadata = () => getHomeMetadata();

export default function Page() {
  return <HomePage currency={DEFAULT_CURRENCY} />;
}
