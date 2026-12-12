import { FeaturesIndexPage, getFeaturesIndexMetadata } from "@/components/marketing/features-index";

export const ensureStatic = "navigation";

export const generateMetadata = () => getFeaturesIndexMetadata();

export default function Features() {
  return <FeaturesIndexPage />;
}
