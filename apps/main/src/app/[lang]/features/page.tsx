import {
  FeaturesIndexPage,
  getFeaturesIndexMetadata,
} from "@/components/marketing/marketing-index";

export const ensureStatic = "navigation";

export const generateMetadata = () => getFeaturesIndexMetadata();

export default function Features() {
  return <FeaturesIndexPage />;
}
