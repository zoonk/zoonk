import {
  FeaturesIndexPage,
  getFeaturesIndexMetadata,
} from "@/components/marketing/marketing-index";
import { PageStyles } from "@zoonk/ui/page-styles";

export const ensureStatic = "navigation";

export const generateMetadata = () => getFeaturesIndexMetadata();

export default function Features() {
  return (
    <>
      <PageStyles file="[lang]/features/page.tsx" />
      <FeaturesIndexPage />
    </>
  );
}
